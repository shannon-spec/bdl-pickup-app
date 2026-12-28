import Link from "next/link";
import { Brand } from "./brand";

export function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className="bdl-footer">
      <div className="ftr-inner">
        <div className="ftr-row">
          <Brand height={44} />
          <nav className="ftr-links" aria-label="Footer">
            <Link href="/grades">Grades</Link>
            <Link href="/terms">Terms</Link>
            <Link href="/privacy">Privacy</Link>
          </nav>
        </div>

        <div className="ftr-row ftr-bottom">
          <span>
            © {year} <b>BDL</b>. Every game counts.
          </span>
          <a
            className="ftr-powered"
            href="https://rivals.com"
            target="_blank"
            rel="noopener"
            aria-label="Powered by Rivals, opens in new tab"
          >
            Powered by
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/rivals-logo.png" alt="" width={72} height={16} />
          </a>
        </div>
      </div>
    </footer>
  );
}
