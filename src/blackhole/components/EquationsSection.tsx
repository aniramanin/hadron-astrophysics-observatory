import React from 'react';

export const EquationsSection: React.FC = () => {
  const formulas = [
    {
      title: 'Raio de Schwarzschild (r_s)',
      equation: 'r_s = 2GM / c²',
      detail:
        'Define o raio do horizonte de eventos para um buraco negro esférico sem rotação (a* = 0).',
    },
    {
      title: 'Dilatação Gravitacional Estática (Schwarzschild)',
      equation: 'dτ / dt = √(1 − r_s / r)',
      detail:
        'Relação entre o tempo próprio (τ) de uma sonda estacionária no raio r e o tempo coordenado (t) no infinito.',
    },
    {
      title: 'Órbita Circular Geodésica (Schwarzschild)',
      equation: 'dτ / dt = √(1 − 3r_s / 2r)',
      detail:
        'Combina o poço gravitacional com a dilatação cinemática da velocidade orbital; diverge na esfera de fótons (1,5 r_s).',
    },
    {
      title: 'Métrica Equatorial de Kerr (Spin a* > 0)',
      equation: 'r₊ = (r_s / 2) · [1 + √(1 − a*²)]',
      detail:
        'A rotação reduz o raio do horizonte externo r₊ e aproxima a órbita estável (ISCO), permitindo dilatações extremas em órbita.',
    },
    {
      title: 'Desvio Espectral Gravitacional (Redshift)',
      equation: '1 + z = (dτ / dt)⁻¹  ·  λ_obs = λ₀(1 + z)',
      detail:
        'Fótons emitidos próximos ao horizonte perdem energia ao escalar o campo gravitacional, deslocando-se para o infravermelho e rádio.',
    },
    {
      title: 'Gradiente de Maré (Espaguetificação)',
      equation: 'Δg = (2GM · Δr) / r³',
      detail:
        'Diferença de aceleração gravitacional entre as extremidades de um corpo de comprimento Δr = 2 m. Cai com M² no horizonte.',
    },
  ];

  return (
    <section
      id="bh-equacoes"
      className="bg-[#070B0A] border border-slate-800 rounded-lg p-5 flex flex-col gap-4"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold text-slate-100">
          Equações da Relatividade Geral Aplicadas
        </h2>
        <span className="text-xs font-mono text-slate-400">
          G = 6,6743×10⁻¹¹ m³·kg⁻¹·s⁻² · c = 299.792.458 m/s
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {formulas.map((item) => (
          <div
            key={item.title}
            className="bg-[#030605] border border-slate-800/90 rounded p-4 flex flex-col justify-between gap-2"
          >
            <div className="text-xs font-semibold text-slate-200">{item.title}</div>
            <div className="font-mono text-sm text-amber-300 bg-[#070B0A] border border-slate-800 rounded px-3 py-2">
              {item.equation}
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">{item.detail}</p>
          </div>
        ))}
      </div>
    </section>
  );
};
