export default function Header() {
  return (
    <>
      <header className="hdr">
        <a href="/"><img className="ais" src="/ais.png" alt="Afghan Initiative Society" /></a>
        <div className="t">
          <b>Human vs AI</b>
          <span>Afghan Initiative Society, University of Lahore</span>
        </div>
        <a className="btn-admin" href="/admin">Admin Login</a>
        <img className="uol" src="/uol.png" alt="University of Lahore" />
      </header>
      <div className="credit">
        <img src="/mes.png" alt="MES" />
        <span>This software is developed by <b>Badar Ahmad</b>, President MES 2026-2027, University of Lahore</span>
      </div>
    </>
  );
}
