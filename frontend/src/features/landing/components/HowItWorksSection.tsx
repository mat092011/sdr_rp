import { Reveal } from './Reveal';

export function HowItWorksSection() {
  return (
    <section id="how-it-works" style={{ padding: '7rem 2rem', maxWidth: 900, margin: '0 auto' }}>
      <Reveal>
        <div style={{ textAlign: 'center', marginBottom: '4rem' }}>
          <div style={{ fontFamily: 'Outfit, sans-serif', fontSize: '0.75rem', color: '#0033e6', letterSpacing: '0.15em', textTransform: 'uppercase', marginBottom: '1rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
            <span style={{ display: 'block', height: 1, width: 32, background: 'linear-gradient(to right, transparent, #0033e6)' }} />
            How It Works
            <span style={{ display: 'block', height: 1, width: 32, background: 'linear-gradient(to left, transparent, #0033e6)' }} />
          </div>
          <h2 style={{ fontFamily: 'Outfit, sans-serif', fontWeight: 700, fontSize: 'clamp(1.75rem, 4vw, 2.75rem)', color: '#f0f4ff', letterSpacing: '-0.025em' }}>
            From zero to pipeline in minutes
          </h2>
        </div>
      </Reveal>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
        {[
          { num: '01', title: 'Connect your workspace', body: 'Your team is onboarded in minutes. Roles, permissions, and AI provider config are set by your admin — no engineering needed.' },
          { num: '02', title: 'Research and generate', body: 'Paste a LinkedIn URL or company name. Neurobound surfaces live signals, then writes tailored emails using proven frameworks — SPIN, AIDA, PAS, and more.' },
          { num: '03', title: 'Train and close', body: 'Run call simulations against an AI buyer. Get coached after each session. Ship better reps, faster.' },
        ].map(({ num, title, body }, i) => (
          <Reveal key={num} delay={i * 120}>
            <div style={{
              display: 'grid', gridTemplateColumns: '80px 1fr', gap: '2rem', alignItems: 'start',
              padding: '2rem', borderRadius: 16, background: 'rgba(8,16,48,0.3)', border: '1px solid rgba(77,120,255,0.1)',
            }}>
              <div style={{ fontFamily: 'Share Tech Mono, monospace', fontSize: '2.5rem', color: 'rgba(0,51,230,0.35)', lineHeight: 1 }}>
                {num}
              </div>
              <div>
                <h3 style={{ fontFamily: 'Outfit, sans-serif', fontWeight: 700, fontSize: '1.125rem', color: '#f0f4ff', marginBottom: '0.5rem' }}>{title}</h3>
                <p style={{ fontFamily: 'Outfit, sans-serif', fontSize: '0.9rem', color: '#85a8ff', lineHeight: 1.7, margin: 0 }}>{body}</p>
              </div>
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  );
}
