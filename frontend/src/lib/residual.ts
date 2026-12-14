function check(ok: boolean, message: string) {
  if (!ok) throw new Error(message);
}
function field(value: number, length: number) {
  check(
    Number.isSafeInteger(value) && value >= 0 && String(value).length <= length,
    'Valor fora do limite.',
  );
  return String(value).padStart(length, '0');
}
function cents(s: string, row: number) {
  check(
    /^\d+,\d{2}$/.test(s),
    'Registro ' +
      row +
      ' inválido. Informe o líquido com duas casas ou 0,00 para excluir.',
  );
  return Number(s.replace(',', ''));
}
export function residual(
  source: string,
  csv: string,
  date: string,
  now = new Date(),
) {
  const lines = source.replace(/\r?\n$/, '').split(/\r?\n/);
  const rows = csv
    .trimEnd()
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/);
  check(
    rows.shift() ===
      'Registro A novembro;Nome na remessa;Valor na remessa de novembro (R$);Residual líquido a pagar (R$)',
    'Use o modelo Residual_13.csv em UTF-8.',
  );
  const [header, batch] = lines;
  const trailer = lines[lines.length - 2],
    end = lines[lines.length - 1];
  check(
    lines.length === rows.length * 2 + 4 &&
      lines.every((l) => l.length === 240) &&
      header.startsWith('34100000      081') &&
      header[142] === '1' &&
      batch.startsWith('34100011C3001040') &&
      trailer.startsWith('34100015') &&
      end.startsWith('34199999') &&
      trailer.slice(17, 23) === field(lines.length - 2, 6) &&
      end.slice(17, 29) === '000001' + field(lines.length, 6),
    'Arquivo incompatível. Confira o lote Itaú e a quantidade de registros.',
  );
  const stamp = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'America/Sao_Paulo',
    dateStyle: 'short',
    timeStyle: 'medium',
  }).format(now);
  check(
    /^\d{4}-\d\d-\d\d$/.test(date) &&
      new Date(date).toISOString().startsWith(date) &&
      date >= stamp.slice(0, 10),
    'Confira a data de pagamento.',
  );
  const br = (d: string) => d.slice(8, 10) + d.slice(5, 7) + d.slice(0, 4);
  const out = [
    header.slice(0, 143) +
      br(stamp) +
      stamp.slice(-8).replaceAll(':', '') +
      header.slice(157),
    batch,
  ];
  const people = new Set<string>();
  const items: { name: string; amount: number }[] = [];
  let original = 0,
    total = 0;
  const missing = rows.filter((r) => !r.split(';')[3]?.trim()).length;
  check(
    !missing,
    missing + ' resíduos em branco. Preencha todos, inclusive os zeros.',
  );
  rows.forEach((row, i) => {
    const cells = row.split(';'),
      [id, name, previous, net] = cells;
    const a = lines[2 + i * 2],
      b = lines[3 + i * 2],
      prefix = '34100013' + field(i + 1, 5);
    const cpf = b.slice(21, 32);
    check(
      cells.length === 4 &&
        id === String(i + 1) &&
        a.startsWith(prefix + 'A001000341') &&
        b.startsWith(prefix + 'B   1000') &&
        /^\d{11}$/.test(cpf) &&
        cpf === a.slice(206, 217) &&
        !people.has(cpf) &&
        name.trim() === a.slice(43, 73).trim() &&
        field(cents(previous, i + 1), 15) === a.slice(119, 134),
      'Divergência ou duplicidade no registro ' + (i + 1),
    );
    people.add(cpf);
    original += Number(a.slice(119, 134));
    const amount = cents(net, i + 1);
    if (!amount) return;
    items.push({ name, amount });
    total += amount;
    const seq = '34100013' + field(items.length, 5);
    out.push(
      seq +
        a.slice(13, 93) +
        br(date) +
        a.slice(101, 119) +
        field(amount, 15) +
        a.slice(134),
      seq + b.slice(13),
    );
  });
  check(
    field(original, 18) === trailer.slice(23, 41),
    'Total da base divergente.',
  );
  check(items.length > 0, 'Nenhum resíduo positivo.');
  out.push(
    trailer.slice(0, 17) +
      field(out.length, 6) +
      field(total, 18) +
      trailer.slice(41),
    end.slice(0, 23) + field(out.length + 2, 6) + end.slice(29),
  );
  return {
    items,
    total,
    excluded: rows.length - items.length,
    txt: out.join('\r\n') + '\r\n',
  };
}
