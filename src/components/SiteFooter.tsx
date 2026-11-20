import { Link } from 'react-router-dom';
import { BrandMark } from './BrandMark';

export function SiteFooter() {
  return (
    <footer className="w-full pt-20 pb-10 px-6 border-t border-black/5 bg-[#faf4eb]/50 backdrop-blur-sm mt-auto">
      <div className="max-w-6xl mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-10 mb-14">
          <div className="md:col-span-2">
            <Link to="/" className="inline-flex items-center gap-3 mb-4">
              <BrandMark className="w-6 h-6" />
              <span className="text-[18px] font-bold tracking-tight text-foreground">Mind Weaver</span>
            </Link>
            <p className="text-[14px] text-muted-foreground max-w-xs leading-relaxed">
              The spatial workspace built for visual thinkers. Map ideas, organize notes, and view every project from seven angles.
            </p>
          </div>

          <div>
            <h4 className="text-[14px] font-bold text-foreground mb-4">Product</h4>
            <ul className="space-y-2.5 text-[14px] text-muted-foreground">
              <li>
                <Link to="/#features" className="hover:text-foreground transition-colors">
                  Features
                </Link>
              </li>
              <li>
                <Link to="/hub" className="hover:text-foreground transition-colors">
                  Workspace Hub
                </Link>
              </li>
              <li>
                <Link to="/space/demo-welcome" className="hover:text-foreground transition-colors">
                  Interactive Canvas
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="pt-8 border-t border-black/5 flex flex-col sm:flex-row items-center justify-between gap-4 text-[12px] text-muted-foreground">
          <p>© 2026 Mind Weaver Inc. Built in Desert Dune.</p>
        </div>
      </div>
    </footer>
  );
}
