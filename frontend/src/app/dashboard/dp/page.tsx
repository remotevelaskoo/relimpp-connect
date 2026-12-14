'use client';
import { useState, useEffect } from 'react';
import { api } from '@/lib/api';
import { residual } from '@/lib/residual';

const money = (c: number) =>
  (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export default function DP() {
  const [allowed, allow] = useState(false);
  const [result, set] = useState<ReturnType<typeof residual>>();
  const [error, fail] = useState('');
  const [busy, wait] = useState(false);
  const [date, change] = useState('');
  useEffect(() => {
    api<{ roles: string[] }>('/auth/me')
      .then((x) =>
        allow(x.roles.some((r) => ['dp', 'platform_admin'].includes(r))),
      )
      .catch(() => allow(false));
  }, []);
  if (!allowed) return <p>Área restrita ao DP e à administração.</p>;
  return (
    <main className="max-w-4xl space-y-5">
      <h1 className="text-2xl font-bold">DP · Resíduos do 13º salário</h1>
      <p>
        Homologação Itaú · Os dados ficam neste navegador. Confira os valores
        antes de baixar. Sem envio ao banco ou ao Financeiro.
      </p>
      <form
        onChange={() => {
          set(undefined);
          fail('');
        }}
        onSubmit={async (e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          wait(true);
          set(undefined);
          fail('');
          try {
            const bytes = new Uint8Array(
              await (data.get('base') as File).arrayBuffer(),
            );
            const source = Array.from(bytes, (b) =>
              String.fromCharCode(b),
            ).join('');
            set(residual(source, await (data.get('csv') as File).text(), date));
          } catch (err) {
            fail(err instanceof Error ? err.message : 'Falha na leitura.');
          } finally {
            wait(false);
          }
        }}
      >
        <fieldset
          disabled={busy}
          className="grid gap-5 rounded-xl bg-white p-6 border"
        >
          <label>
            Remessa de novembro{' '}
            <input
              className="block"
              type="file"
              name="base"
              accept=".txt"
              required
            />
          </label>
          <label>
            Residual_13.csv · Use 0,00 para excluir{' '}
            <input
              className="block"
              type="file"
              name="csv"
              accept=".csv"
              required
            />
          </label>
          <label>
            Data de pagamento{' '}
            <input
              type="date"
              required
              value={date}
              onChange={(e) => change(e.target.value)}
            />
          </label>
          <button className="bg-slate-800 text-white rounded p-3">
            Conferir remessa
          </button>
        </fieldset>
      </form>
      {error && (
        <p role="alert" className="text-red-800">
          {error}
        </p>
      )}
      {result && (
        <section className="space-y-4">
          <strong>
            {result.items.length} pagamentos · {result.excluded} excluídos ·{' '}
            {money(result.total)}
          </strong>
          <div className="max-h-80 overflow-auto">
            {result.items.map((x, i) => (
              <div className="flex justify-between border-b py-2" key={i}>
                <span>{x.name}</span>
                {money(x.amount)}
              </div>
            ))}
          </div>
          <button
            className="rounded bg-emerald-800 text-white p-3"
            onClick={() => {
              const a = document.createElement('a');
              a.href = URL.createObjectURL(
                new Blob([Uint8Array.from(result.txt, (c) => c.charCodeAt(0))]),
              );
              a.download = 'HOMOLOGACAO_residual_13_' + date + '.txt';
              a.click();
              setTimeout(() => URL.revokeObjectURL(a.href), 10000);
              set(undefined);
            }}
          >
            Conferi os valores · Baixar TXT para homologação
          </button>
        </section>
      )}
    </main>
  );
}
