import { useEffect } from "react";
import { ArrowDownToLine, ArrowRight, CalendarDays, Check, HardDrive, ShieldCheck, Sparkles, Timer, Wind } from "lucide-react";
import "./download.css";

const installerUrl = (() => {
  const configuredUrl = import.meta.env.VITE_WINDOWS_INSTALLER_URL?.trim();
  if (!configuredUrl) return null;

  try {
    const url = new URL(configuredUrl);
    if (
      url.protocol !== "https:" ||
      url.hostname !== "github.com" ||
      !url.pathname.endsWith("/releases/download/v0.1.0/ADHD-Planner-Setup.exe")
    ) return null;
    return url.href;
  } catch {
    return null;
  }
})();

const features = [
  { icon: CalendarDays, title: "Plan with clarity", copy: "Bring tasks, calendar events, and weekly plans into one calm workspace." },
  { icon: Wind, title: "Make room to think", copy: "Capture loose thoughts in Brain Dump and turn them into manageable next steps." },
  { icon: Timer, title: "Focus gently", copy: "Start a focus session when you are ready, with less pressure and more momentum." },
  { icon: HardDrive, title: "Work offline", copy: "Your planner is built for local access, so your day stays close even without a connection." }
];

export default function Download() {
  useEffect(() => {
    const previousTitle = document.title;
    document.title = "Download ADHD Planner for Windows";
    return () => { document.title = previousTitle; };
  }, []);

  return (
    <main className="download-page">
      <header className="download-nav">
        <a className="download-brand" href="/" aria-label="ADHD Planner home">
          <img src="/adhd-planner-icon.png" alt="" />
          <span><strong>ADHD Planner</strong><small>A calmer way to plan</small></span>
        </a>
        <a className="download-nav-link" href="/login">Open planner <ArrowRight size={16} aria-hidden="true" /></a>
      </header>

      <section className="download-hero">
        <div className="download-hero-copy">
          <span className="download-eyebrow"><Sparkles size={14} aria-hidden="true" /> YOUR DAY, WITH A LITTLE MORE SPACE</span>
          <h1>A softer place to <em>get things done.</em></h1>
          <p>Meet ADHD Planner for Windows: thoughtful tools for tasks, time, and focus — designed to make planning feel lighter.</p>
          {installerUrl ? (
            <a className="windows-download-button" href={installerUrl}>
              <ArrowDownToLine size={19} aria-hidden="true" />
              <span>Download for Windows<small>Version 0.1.0 · 64-bit installer</small></span>
            </a>
          ) : (
            <button className="windows-download-button is-unavailable" type="button" disabled>
              <ArrowDownToLine size={19} aria-hidden="true" />
              <span>Download for Windows<small>Installer link is not available yet</small></span>
            </button>
          )}
          <div className="download-trust"><ShieldCheck size={16} aria-hidden="true" /> Windows 10 and 11 <span aria-hidden="true">·</span> x64</div>
        </div>
        <div className="download-hero-art" aria-hidden="true">
          <div className="download-art-glow" />
          <div className="download-art-card">
            <div className="download-art-top"><span /><span /><span /></div>
            <div className="download-art-date">TODAY, AT YOUR PACE</div>
            <div className="download-art-title">A little progress<br />is still progress.</div>
            <div className="download-art-task"><span className="download-art-check"><Check size={14} /></span><span>Choose one small thing</span><b>10 min</b></div>
            <div className="download-art-task"><span className="download-art-check is-done"><Check size={14} /></span><span className="is-done">Take a mindful pause</span><b>Done</b></div>
            <div className="download-art-note"><Wind size={17} /> You can begin wherever you are.</div>
          </div>
          <span className="download-art-spark download-art-spark-one">✳</span>
          <span className="download-art-spark download-art-spark-two">✦</span>
        </div>
      </section>

      <section className="download-features" aria-labelledby="download-features-title">
        <div className="download-section-heading">
          <span className="download-eyebrow">MADE FOR REAL-LIFE DAYS</span>
          <h2 id="download-features-title">Support for the way your mind works.</h2>
        </div>
        <div className="download-feature-grid">
          {features.map(({ icon: Icon, title, copy }) => (
            <article className="download-feature" key={title}>
              <span className="download-feature-icon"><Icon size={20} aria-hidden="true" /></span>
              <h3>{title}</h3>
              <p>{copy}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="download-install" aria-labelledby="download-install-title">
        <div className="download-install-copy">
          <span className="download-eyebrow">UP AND RUNNING IN A FEW STEPS</span>
          <h2 id="download-install-title">Start with a clean slate.</h2>
          <p>Download the Windows installer and follow the setup wizard. Your Desktop and Start Menu shortcuts will be ready when setup is complete.</p>
        </div>
        <ol className="download-steps">
          <li><span>01</span><div><strong>Download the installer</strong><p>Choose “Download for Windows” above.</p></div></li>
          <li><span>02</span><div><strong>Open the setup file</strong><p>Run <code>ADHD-Planner-Setup.exe</code> and follow the prompts.</p></div></li>
          <li><span>03</span><div><strong>Make it your own</strong><p>Launch ADHD Planner from your Desktop or Start Menu.</p></div></li>
        </ol>
      </section>

      <section className="download-requirements">
        <div><span className="download-eyebrow">SYSTEM REQUIREMENTS</span><h2>For your Windows PC</h2></div>
        <ul>
          <li><Check size={17} aria-hidden="true" /> Windows 10 or Windows 11</li>
          <li><Check size={17} aria-hidden="true" /> 64-bit (x64) processor</li>
          <li><Check size={17} aria-hidden="true" /> Internet connection for sync and sign-in</li>
        </ul>
      </section>

      <footer className="download-footer">
        <a className="download-brand" href="/" aria-label="ADHD Planner home">
          <img src="/adhd-planner-icon.png" alt="" />
          <span><strong>ADHD Planner</strong><small>A calmer way to plan</small></span>
        </a>
        <span>One small step at a time.</span>
      </footer>
    </main>
  );
}
