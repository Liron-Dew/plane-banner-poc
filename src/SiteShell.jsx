import { useEffect, useRef, useState } from 'react';

export const asset = (file) => import.meta.env.BASE_URL + 'assets/images/' + file;

const nav = [
  ['About', '#about'], ['Our Fleet', '#fleet'], ['Pilot Training', '#training'],
  ['Admissions', '#contact'], ['Careers', 'mailto:careers@vestta.com'], ['Insights'],
];
const programmes = [
  'Student Pilot Licence (SPL)', 'Private Pilot Licence (PPL)', 'Commercial Pilot Licence (CPL)',
  'Multi-Engine Rating', 'Instrument Rating (IR)',
];
const quickLinks = [
  [['Home', '#top'], ['About Us', '#about'], ...nav.slice(1, 4)],
  [['Safety'], ...nav.slice(4), ['Terms & Conditions'], ['Your Privacy Choices']],
];
const social = [
  ['Instagram', 'insta.webp', 26, 26], ['Facebook', 'fb.webp', 16, 26],
  ['LinkedIn', 'LinkedIn.webp', 26, 26], ['X', 'twitter.webp', 22, 22],
];

function SiteLink({ label, href, openPreview, children }) {
  return (
    <a href={href || '#preview'} onClick={(event) => {
      if (href) return;
      event.preventDefault();
      openPreview(label);
    }} aria-label={children ? label : undefined}>{children || label}</a>
  );
}

export function Header({ concepts, activeIndex, selectConcept }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const header = useRef(null);
  const menuButton = useRef(null);

  useEffect(() => {
    const element = header.current;
    const compact = window.matchMedia('(max-width: 1023px)');
    let lastY = window.scrollY;

    function syncScroll() {
      const y = Math.max(0, window.scrollY);
      element.classList.toggle('is-scrolled', y > 8);
      if (y <= 8 || menuOpen) element.classList.remove('is-hidden');
      else if (Math.abs(y - lastY) >= 8) element.classList.toggle('is-hidden', y > lastY);
      if (y <= 8 || Math.abs(y - lastY) >= 8) lastY = y;
    }

    function syncMenu(event) {
      if (!event.matches) setMenuOpen(false);
    }

    syncScroll();
    window.addEventListener('scroll', syncScroll, { passive: true });
    compact.addEventListener('change', syncMenu);
    return () => {
      window.removeEventListener('scroll', syncScroll);
      compact.removeEventListener('change', syncMenu);
    };
  }, [menuOpen]);

  const closeMenu = () => setMenuOpen(false);

  return (
    <header className="header" ref={header} onKeyDown={(event) => {
      if (event.key === 'Escape' && menuOpen) {
        closeMenu();
        menuButton.current.focus();
      }
    }}>
      <a href="#top" className="brand" onClick={closeMenu}>
        <img src={asset('brand.webp')} alt="Vestta Aerospace" width="320" height="81" />
      </a>
      <nav className="concept-menu" id="main-navigation" aria-label="Homepage concepts">
        {concepts.map(({ name, Hero }, index) => (
          <button
            key={name}
            type="button"
            aria-pressed={index === activeIndex}
            disabled={!Hero}
            title={Hero ? name : name + ' · Coming later'}
            onClick={() => {
              closeMenu();
              selectConcept(index);
              window.scrollTo({ top: 0, behavior: 'instant' });
            }}
          >
            Option {index + 1}
          </button>
        ))}
      </nav>
      <div className="header-actions">
        <a className="pill" href="#contact" onClick={closeMenu}>Contact Us</a>
        <button ref={menuButton} className="menu-toggle" type="button" aria-label={menuOpen ? 'Close navigation' : 'Open navigation'} aria-expanded={menuOpen} aria-controls="main-navigation" onClick={() => setMenuOpen((open) => !open)}>
          <span aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}

export function Footer({ openPreview }) {
  const footerLogo = useRef(null);
  const [animateLogo, setAnimateLogo] = useState(false);

  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const observer = new IntersectionObserver(([entry]) => {
      setAnimateLogo(entry.isIntersecting && !motion.matches);
    }, { threshold: .15 });

    const syncMotion = () => {
      setAnimateLogo(false);
      observer.disconnect();
      if (!motion.matches) observer.observe(footerLogo.current);
    };

    syncMotion();
    motion.addEventListener('change', syncMotion);
    return () => {
      observer.disconnect();
      motion.removeEventListener('change', syncMotion);
    };
  }, []);

  return (
    <footer className="footer wrap">
      <section className="contact" id="contact" aria-labelledby="contact-title">
        <div>
          <p>Have a future in aviation?</p>
          <h2 id="contact-title">Let’s Connect</h2>
          <a className="pill pill-wide" href="mailto:privacy@vestta.com?subject=Pilot%20training%20enquiry">Enquire Now</a>
        </div>
        <div className="footer-programmes">
          <h3>Programs</h3>
          {programmes.map((label) => <a key={label} href="#training">{label}</a>)}
        </div>
        <nav className="quick-links" aria-label="Footer navigation">
          <h3>Quick Links</h3>
          {quickLinks.map((group) => (
            <div key={group[0][0]}>
              {group.map(([label, href]) => <SiteLink key={label} label={label} href={href} openPreview={openPreview} />)}
            </div>
          ))}
        </nav>
        <nav className="social" aria-label="Social media">
          {social.map(([label, file, width, height]) => (
            <SiteLink key={label} label={label} openPreview={openPreview}>
              <img src={asset(file)} alt="" width={width} height={height} loading="lazy" />
            </SiteLink>
          ))}
        </nav>
      </section>
      <a ref={footerLogo} className="footer-logo" href="#top" aria-label="Back to the home banner">
        <img src={asset(animateLogo ? 'vestta_logo_animate.gif?once' : 'logo.webp')} alt="Vestta" width="1000" height="253" loading="lazy" />
      </a>
      <div className="footer-disclaimers">
        <div>
          <h3>Regulatory Disclaimer</h3>
          <p>Vestta Aerospace Flight Training Private Limited is presented in this content as a proposed flying training organisation. It does not represent itself as a DGCA-approved FTO at this stage. No regulated flight training will be offered or commenced unless and until the necessary approvals are obtained. Proposed courses, aircraft, facilities, fees and dates are subject to confirmation.</p>
        </div>
        <div id="career">
          <h3>Career Disclaimer</h3>
          <p>Training does not guarantee a pilot licence, airline employment or a specific career outcome. Licences are issued by the competent authority subject to applicable eligibility and licensing requirements.</p>
        </div>
      </div>
      <p className="copyright">© 2026 Vestta Aerospace Flight Training Private Limited. All rights reserved</p>
    </footer>
  );
}

export function PreviewDialog({ title, close }) {
  const dialog = useRef(null);

  useEffect(() => {
    const element = dialog.current;
    if (title && !element.open) element.showModal();
    if (!title && element.open) element.close();
  }, [title]);

  return (
    <dialog ref={dialog} className="dialog preview-dialog" id="preview" aria-labelledby="dialog-title" onClose={close}>
      <h2 id="dialog-title">{title}</h2>
      <p>This section is outside the homepage preview.</p>
      <form method="dialog"><button className="pill" autoFocus>Back to preview</button></form>
    </dialog>
  );
}
