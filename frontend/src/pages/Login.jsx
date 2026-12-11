import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import toast from 'react-hot-toast';
import {
  FiLock, FiMail, FiCheckCircle, FiClock, FiShield, FiZap,
  FiPackage, FiShoppingCart, FiBarChart2, FiUsers, FiFileText,
  FiTruck, FiDatabase, FiArrowRight, FiArrowLeft, FiChevronDown,
  FiBriefcase, FiBox, FiTrendingUp,
} from 'react-icons/fi';

// ─── Static data ────────────────────────────────────────────────────────────

const METRICS = [
  { value: '1000+', label: 'Products tracked' },
  { value: '6', label: 'Core modules' },
  { value: '4', label: 'Staff roles' },
  { value: '24/7', label: 'Real-time stock sync' },
];

const MODULES = [
  { name: 'Billing & Issue', desc: 'Create outward slips in seconds with automatic totals, discounts and print-ready output.', icon: FiShoppingCart },
  { name: 'Stock Management', desc: 'Live stock levels, reorder points and low-stock alerts before an item runs out.', icon: FiPackage },
  { name: 'Inwards', desc: 'Record incoming goods with supplier, invoice number and quantity, stock updates instantly.', icon: FiTruck },
  { name: 'Departments', desc: 'Track exactly which department received what, and at what value.', icon: FiBriefcase },
  { name: 'Staff & Roles', desc: 'Owner, manager, cashier and worker, each login sees only what their role needs.', icon: FiUsers },
  { name: 'Reports & Analytics', desc: 'Daily, monthly and department-wise issue value, exportable to Excel.', icon: FiBarChart2 },
];

const WORKFLOW = [
  { n: '01', title: 'Stock in', desc: 'Log incoming goods against a supplier invoice. Counts update the moment you save.', icon: FiTruck },
  { n: '02', title: 'Issue stock', desc: 'Create an outward slip for a department or project, with quantities and values.', icon: FiFileText },
  { n: '03', title: 'Track', desc: 'Every unit is logged as it moves, nothing waits for an end-of-day sync.', icon: FiBox },
  { n: '04', title: 'Review', desc: 'Close the day against reports that already match what is on the shelf.', icon: FiCheckCircle },
];

const TRUST = [
  { title: 'Role-based access', desc: 'Every login is scoped by JWT authentication, staff only reach what their role permits.', icon: FiShield },
  { title: 'Consistent records', desc: 'Built on PostgreSQL so stock and issue history stay accurate, even under load.', icon: FiDatabase },
  { title: 'Exportable reports', desc: 'Download slips, stock lists and low-stock reports to Excel for audits or records.', icon: FiFileText },
];

const MANAGER_DUTIES = [
  'Create outward slips for departments and projects',
  'Add products and record inwards as goods arrive',
  'Adjust stock and check levels in real time',
  'See today\'s issued value without asking anyone',
];

const OWNER_DUTIES = [
  'Read daily and monthly issue value at a glance',
  'See which products and departments matter most',
  'Manage staff and decide exactly what they can access',
  'Export reports for any date range to Excel',
];

// ─── Animation styles (injected once) ───────────────────────────────────────

const AnimStyles = () => (
  <style>{`
    /* scroll-reveal */
    .hp-el {
      opacity: 0;
      transform: translateY(24px);
      transition: opacity 0.7s cubic-bezier(0.22,1,0.36,1),
                  transform 0.7s cubic-bezier(0.22,1,0.36,1);
    }
    .hp-visible .hp-el { opacity: 1; transform: translateY(0); }

    /* stagger helpers */
    .hp-visible .hp-s1  { transition-delay: 0.04s; }
    .hp-visible .hp-s2  { transition-delay: 0.10s; }
    .hp-visible .hp-s3  { transition-delay: 0.16s; }
    .hp-visible .hp-s4  { transition-delay: 0.22s; }
    .hp-visible .hp-s5  { transition-delay: 0.28s; }
    .hp-visible .hp-s6  { transition-delay: 0.34s; }

    /* hero entrance */
    @keyframes heroUp {
      from { opacity: 0; transform: translateY(24px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    .hero-anim-1 { animation: heroUp 0.7s cubic-bezier(0.22,1,0.36,1) 0.05s both; }
    .hero-anim-2 { animation: heroUp 0.7s cubic-bezier(0.22,1,0.36,1) 0.15s both; }
    .hero-anim-3 { animation: heroUp 0.7s cubic-bezier(0.22,1,0.36,1) 0.25s both; }
    .hero-anim-4 { animation: heroUp 0.7s cubic-bezier(0.22,1,0.36,1) 0.35s both; }
    .hero-anim-5 { animation: heroUp 0.7s cubic-bezier(0.22,1,0.36,1) 0.45s both; }

    /* nav blur */
    .hp-nav {
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
    }

    /* light form input */
    .hp-input {
      background: #fff;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      color: #0f172a;
      transition: border-color 0.2s, box-shadow 0.2s;
    }
    .hp-input::placeholder { color: #94a3b8; }
    .hp-input:focus {
      outline: none;
      border-color: #312e81;
      box-shadow: 0 0 0 3px rgba(49,46,129,0.12);
    }

    /* gentle bar grow for the mock chart */
    @keyframes barGrow {
      from { transform: scaleY(0); }
      to   { transform: scaleY(1); }
    }
    .mock-bar {
      transform-origin: bottom;
      animation: barGrow 0.7s cubic-bezier(0.22,1,0.36,1) both;
    }

    @media (prefers-reduced-motion: reduce) {
      .hp-el { transition: none; opacity: 1; transform: none; }
      .hero-anim-1,.hero-anim-2,.hero-anim-3,.hero-anim-4,.hero-anim-5 { animation: none; opacity:1; transform:none; }
      .mock-bar { animation: none; }
    }
  `}</style>
);

// ─── Reusable hook for IntersectionObserver ──────────────────────────────────

function useScrollReveal(deps = []) {
  const refs = useRef([]);
  refs.current = [];
  const addRef = (el) => {
    if (el && !refs.current.includes(el)) refs.current.push(el);
  };

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('hp-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -48px 0px' }
    );
    refs.current.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return addRef;
}

// ─── Small building blocks ───────────────────────────────────────────────────

const SectionLabel = ({ children }) => (
  <p className="text-xs font-semibold tracking-[0.18em] uppercase text-indigo-900/60 mb-3">
    {children}
  </p>
);

// Fake dashboard preview rendered in the hero, makes the page feel like a real product
const DashboardMock = () => {
  const bars = [38, 55, 44, 70, 62, 85, 58, 74, 90, 66, 80, 95];
  return (
    <div className="bg-white rounded-2xl shadow-xl shadow-slate-900/[0.08] border border-slate-200 overflow-hidden">
      {/* window chrome */}
      <div className="flex items-center gap-1.5 px-4 h-10 border-b border-slate-100 bg-slate-50">
        <span className="w-2.5 h-2.5 rounded-full bg-slate-300" />
        <span className="w-2.5 h-2.5 rounded-full bg-slate-300" />
        <span className="w-2.5 h-2.5 rounded-full bg-slate-300" />
        <span className="ml-3 text-[10px] font-medium text-slate-400 tracking-wide">ims · dashboard</span>
      </div>
      <div className="flex">
        {/* mini sidebar */}
        <div className="hidden sm:block w-28 border-r border-slate-100 bg-slate-50/60 p-3 space-y-1.5">
          {['Dashboard', 'Stocks', 'Inwards', 'Outwards', 'Staff'].map((item, i) => (
            <div
              key={item}
              className={`text-[10px] font-medium rounded-md px-2 py-1.5 ${
                i === 0 ? 'bg-indigo-950 text-white' : 'text-slate-500'
              }`}
            >
              {item}
            </div>
          ))}
        </div>
        {/* mini content */}
        <div className="flex-1 p-4 sm:p-5">
          <div className="grid grid-cols-3 gap-3 mb-4">
            {[
              { label: 'Issued value', val: '₹4.2L', tone: 'text-emerald-600' },
              { label: 'Total slips', val: '128', tone: 'text-indigo-950' },
              { label: 'Low stock', val: '7', tone: 'text-amber-600' },
            ].map((s) => (
              <div key={s.label} className="rounded-lg border border-slate-100 bg-slate-50/70 p-3">
                <p className="text-[9px] font-semibold uppercase tracking-wider text-slate-400">{s.label}</p>
                <p className={`text-base sm:text-lg font-bold ${s.tone}`}>{s.val}</p>
              </div>
            ))}
          </div>
          <div className="rounded-lg border border-slate-100 p-3">
            <p className="text-[9px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
              Issue value · last 12 days
            </p>
            <div className="flex items-end gap-1.5 h-20">
              {bars.map((h, i) => (
                <div
                  key={i}
                  className="mock-bar flex-1 rounded-sm bg-indigo-950/85"
                  style={{ height: `${h}%`, animationDelay: `${0.5 + i * 0.05}s` }}
                />
              ))}
            </div>
          </div>
          <div className="mt-3 space-y-1.5">
            {['#SLP-0128 · Cutting dept', '#SLP-0127 · Packing dept', '#SLP-0126 · Maintenance'].map((t) => (
              <div key={t} className="flex items-center justify-between text-[10px] text-slate-500">
                <span>{t}</span>
                <span className="text-slate-300">—</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

// ─── Login component ─────────────────────────────────────────────────────────

const Login = () => {
  const [showLoginForm, setShowLoginForm] = useState(false);
  const [email, setEmail]           = useState('');
  const [password, setPassword]     = useState('');
  const [loading, setLoading]       = useState(false);
  const [scrolled, setScrolled]     = useState(false);
  const { login }                   = useAuth();
  const navigate                    = useNavigate();
  const addRef                      = useScrollReveal([]);

  // Navbar shadow on scroll
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const result = await login(email, password);
      if (result.success) {
        const userRole = result.user.role;
        let welcomeMessage = `Welcome back, ${result.user.full_name || result.user.email}!`;
        let redirectPath = '/';

        // Role-based routing and messages
        if (userRole === 'owner') {
          welcomeMessage = `Welcome back, Owner!`;
          redirectPath = '/analytics';
        } else if (userRole === 'manager') {
          welcomeMessage = `Welcome back, Manager!`;
          redirectPath = '/';
        } else if (userRole === 'cashier') {
          welcomeMessage = `Welcome back, Cashier!`;
          redirectPath = '/billing';
        } else if (userRole === 'worker') {
          welcomeMessage = `Welcome back, Worker!`;
          redirectPath = '/inventory';
        }

        toast.success(welcomeMessage);
        navigate(redirectPath);
      } else {
        toast.error(result.error);
      }
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Invalid credentials');
    } finally {
      setLoading(false);
    }
  };

  // ── Login form (shown when user clicks login) ────────────────────────────────
  if (showLoginForm) {
    return (
      <div className="min-h-screen flex bg-white">
        <AnimStyles />

        {/* Left, branding panel */}
        <div className="hidden lg:flex lg:w-[46%] relative overflow-hidden bg-indigo-950 text-white">
          {/* subtle grid bg */}
          <div
            className="absolute inset-0 opacity-[0.06]"
            style={{
              backgroundImage:
                'linear-gradient(#fff 1px,transparent 1px),linear-gradient(90deg,#fff 1px,transparent 1px)',
              backgroundSize: '48px 48px',
            }}
          />
          <div className="relative z-10 flex flex-col justify-between h-full w-full p-14">
            {/* top */}
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-white flex items-center justify-center overflow-hidden">
                <img src="/logo.png" alt="IMS" className="w-6 h-6 object-contain" />
              </div>
              <span className="text-sm font-semibold tracking-widest uppercase text-white/80">IMS · OAKnORE</span>
            </div>

            {/* center */}
            <div>
              <h1 className="text-4xl xl:text-5xl font-bold tracking-tight leading-[1.1] mb-5">
                Sign in to your<br />dashboard.
              </h1>
              <p className="text-white/60 text-lg leading-relaxed max-w-sm">
                One login for every role, the system routes you straight to the dashboard that belongs to you.
              </p>
              <div className="mt-12 grid grid-cols-2 gap-x-6 gap-y-7">
                {[
                  { icon: FiZap,         title: 'Fast',      desc: 'Built for the counter' },
                  { icon: FiShield,      title: 'Secure',    desc: 'JWT-based sessions' },
                  { icon: FiClock,       title: 'Always on', desc: 'Available 24/7' },
                  { icon: FiCheckCircle, title: 'Reliable',  desc: 'Consistent records' },
                ].map((f) => (
                  <div key={f.title} className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-lg bg-white/10 flex items-center justify-center shrink-0 mt-0.5">
                      <f.icon className="w-4 h-4 text-white/80" />
                    </div>
                    <div>
                      <p className="font-semibold text-sm">{f.title}</p>
                      <p className="text-white/45 text-xs mt-0.5">{f.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* bottom */}
            <p className="text-xs text-white/35">© 2026 OAKnORE · Internal use only</p>
          </div>
        </div>

        {/* Right, form panel */}
        <div className="w-full lg:w-[54%] flex items-center justify-center p-8 lg:p-14 bg-white">
          <div className="w-full max-w-[400px]">
            <button
              onClick={() => setShowLoginForm(false)}
              className="flex items-center gap-1.5 text-slate-400 hover:text-slate-700 mb-10 transition-colors text-sm"
            >
              <FiArrowLeft className="w-4 h-4" />
              Back to home
            </button>

            <div className="mb-9">
              <p className="text-xs font-semibold text-indigo-900/60 tracking-[0.18em] uppercase mb-3">
                Secure access
              </p>
              <h2 className="text-3xl font-bold text-slate-900 tracking-tight">Sign in</h2>
              <p className="text-slate-500 mt-2 text-sm">
                Enter your credentials to access your dashboard.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-2 tracking-wide uppercase">
                  User ID
                </label>

                <div className="relative">
                  <FiMail className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4 z-10" />

                  {/* Ghost suggestion */}
                  {email && !email.includes('@') && (
                    <div
                      className="absolute left-10 right-4 top-1/2 -translate-y-1/2
                                pointer-events-none text-sm whitespace-pre"
                    >
                      <span className="invisible">{email}</span>
                      <span className="text-slate-300">@oaknore.in</span>
                    </div>
                  )}

                  <input
                    type="text"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    onBlur={(e) => {
                      const value = e.target.value.trim();

                      if (value && !value.includes('@')) {
                        setEmail(`${value}@oaknore.in`);
                      }
                    }}
                    className="hp-input relative w-full pl-10 pr-4 py-3 text-sm"
                    placeholder="admin"
                    required
                    autoComplete="username"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-2 tracking-wide uppercase">
                  Password
                </label>
                <div className="relative">
                  <FiLock className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4" />
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="hp-input w-full pl-10 pr-4 py-3 text-sm"
                    placeholder="•••••••••••"
                    required
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full mt-2 py-3.5 bg-indigo-950 text-white text-sm font-bold rounded-xl
                           hover:bg-indigo-900 active:scale-[0.98] transition-all
                           disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                {loading ? (
                  <>
                    <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                    </svg>
                    Signing in…
                  </>
                ) : (
                  <>Sign in <FiArrowRight className="w-4 h-4" /></>
                )}
              </button>
            </form>

            <p className="mt-8 text-xs text-slate-400 text-center">
              Access is limited to authorised OAKnORE staff.
            </p>
          </div>
        </div>
      </div>
    );
  }

  // ── Homepage ───────────────────────────────────────────────────────────────
  return (
    <div className="bg-white text-slate-900 min-h-screen">
      <AnimStyles />

      {/* ── Fixed Navbar ── */}
      <nav
        className={`hp-nav fixed top-0 inset-x-0 z-50 transition-all duration-300
          ${scrolled ? 'bg-white/90 border-b border-slate-200 shadow-sm' : 'bg-white/60 border-b border-transparent'}`}
      >
        <div className="max-w-7xl mx-auto px-6 sm:px-10 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <img src="/logo.png" alt="IMS" className="w-8 h-8 object-contain" />
            <div className="leading-tight">
              <span className="block text-sm font-bold tracking-wide text-slate-900">IMS</span>
              <span className="block text-[10px] text-slate-400 -mt-0.5">OAKnORE</span>
            </div>
          </div>
          <button
            onClick={() => setShowLoginForm(true)}
            className="px-5 py-2 bg-indigo-950 text-white text-sm font-semibold rounded-lg hover:bg-indigo-900 active:scale-95 transition-all"
          >
            Sign in
          </button>
        </div>
      </nav>

      {/* ── 1. HERO ── */}
      <section className="relative overflow-hidden pt-16">
        {/* soft background wash */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, #f8fafc 0%, #eef2f7 45%, #ffffff 100%)',
          }}
        />
        {/* faint grid */}
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.5]"
          style={{
            backgroundImage:
              'linear-gradient(rgba(15,23,42,0.05) 1px,transparent 1px),linear-gradient(90deg,rgba(15,23,42,0.05) 1px,transparent 1px)',
            backgroundSize: '56px 56px',
            maskImage: 'linear-gradient(180deg, black, transparent 75%)',
            WebkitMaskImage: 'linear-gradient(180deg, black, transparent 75%)',
          }}
        />

        <div className="relative z-10 max-w-7xl mx-auto px-6 sm:px-10 pt-20 pb-16 lg:pt-28 lg:pb-24 grid lg:grid-cols-2 gap-14 items-center">
          <div>
            {/* Badge */}
            <div className="hero-anim-1 inline-flex items-center gap-2 border border-slate-300 bg-white rounded-full px-4 py-1.5 mb-8 shadow-sm">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              <span className="text-xs font-medium text-slate-600 tracking-wide">
                OAKnORE · Inventory Management System
              </span>
            </div>

            {/* Headline */}
            <h1 className="hero-anim-2 text-[clamp(2.4rem,5vw,4rem)] font-extrabold tracking-tight leading-[1.05] text-slate-900">
              Inventory, billing &amp; staff,{' '}
              <span className="text-indigo-950">managed in one place.</span>
            </h1>

            {/* Sub */}
            <p className="hero-anim-3 mt-6 text-lg text-slate-500 max-w-xl leading-relaxed">
              IMS is OAKnORE&apos;s internal platform for tracking stock, recording
              inwards and outwards, and keeping every department on the same page,
              in real time.
            </p>

            {/* CTAs */}
            <div className="hero-anim-4 mt-9 flex flex-col sm:flex-row gap-3">
              <button
                onClick={() => setShowLoginForm(true)}
                className="group inline-flex items-center justify-center gap-2 px-7 py-3.5 bg-indigo-950 text-white text-sm font-bold
                           rounded-xl hover:bg-indigo-900 active:scale-[0.97] transition-all shadow-lg shadow-indigo-950/20"
              >
                Sign in to dashboard
                <FiArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
              </button>
              <a
                href="#modules"
                className="inline-flex items-center justify-center gap-2 px-7 py-3.5 bg-white text-slate-700 text-sm font-semibold
                           rounded-xl border border-slate-300 hover:border-slate-400 hover:bg-slate-50 active:scale-[0.97] transition-all"
              >
                Explore modules
              </a>
            </div>

            <p className="hero-anim-5 mt-8 flex items-center gap-2 text-slate-400 text-sm">
              <FiChevronDown className="w-4 h-4" />
              Role-based access · Real-time updates
            </p>
          </div>

          {/* Product preview */}
          <div className="hero-anim-4 relative">
            <DashboardMock />
            {/* floating chip */}
            <div className="absolute -bottom-5 -left-4 sm:-left-8 bg-white border border-slate-200 rounded-xl shadow-lg px-4 py-3 flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-emerald-50 flex items-center justify-center">
                <FiTrendingUp className="w-4 h-4 text-emerald-600" />
              </div>
              <div>
                <p className="text-xs font-bold text-slate-900">Stock synced</p>
                <p className="text-[11px] text-slate-400">just now</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── 2. METRICS STRIP ── */}
      <section ref={addRef} className="border-y border-slate-200 bg-slate-50">
        <div className="max-w-7xl mx-auto px-6 sm:px-10">
          <div className="grid grid-cols-2 lg:grid-cols-4 divide-x divide-slate-200">
            {METRICS.map((m, i) => (
              <div key={m.label} className={`hp-el hp-s${i + 1} py-10 lg:py-12 px-6 text-center`}>
                <div className="text-3xl sm:text-4xl font-extrabold text-slate-900 tabular-nums mb-1.5">
                  {m.value}
                </div>
                <div className="text-slate-500 text-sm">{m.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── 3. MODULES ── */}
      <section id="modules" ref={addRef} className="bg-white">
        <div className="max-w-7xl mx-auto px-6 sm:px-10 py-20 lg:py-24">
          <div className="max-w-2xl mb-14">
            <div className="hp-el hp-s1"><SectionLabel>Modules</SectionLabel></div>
            <h2 className="hp-el hp-s2 text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight text-slate-900">
              Everything the store runs on
            </h2>
            <p className="hp-el hp-s3 mt-4 text-slate-500 leading-relaxed">
              Six connected modules that share one source of truth, no more
              mismatched registers or end-of-month surprises.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {MODULES.map((mod, i) => {
              const Icon = mod.icon;
              return (
                <div
                  key={mod.name}
                  className={`hp-el hp-s${(i % 3) + 1} group rounded-2xl border border-slate-200 bg-white p-7
                              hover:border-indigo-200 hover:shadow-lg hover:shadow-slate-900/[0.05] transition-all`}
                >
                  <div className="w-11 h-11 rounded-xl bg-indigo-950/[0.06] flex items-center justify-center mb-5
                                  group-hover:bg-indigo-950 transition-colors">
                    <Icon className="w-5 h-5 text-indigo-950 group-hover:text-white transition-colors" />
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 mb-2">{mod.name}</h3>
                  <p className="text-slate-500 text-sm leading-relaxed">{mod.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ── 4. WORKFLOW ── */}
      <section ref={addRef} className="bg-slate-50 border-y border-slate-200">
        <div className="max-w-7xl mx-auto px-6 sm:px-10 py-20 lg:py-24">
          <div className="max-w-2xl mb-14">
            <div className="hp-el hp-s1"><SectionLabel>Workflow</SectionLabel></div>
            <h2 className="hp-el hp-s2 text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight text-slate-900">
              How a typical day runs
            </h2>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {WORKFLOW.map((step, i) => {
              const Icon = step.icon;
              return (
                <div
                  key={step.n}
                  className={`hp-el hp-s${i + 1} relative rounded-2xl border border-slate-200 bg-white p-7
                              hover:border-indigo-200 hover:shadow-lg hover:shadow-slate-900/[0.05] transition-all`}
                >
                  <span className="absolute top-6 right-7 text-4xl font-extrabold text-slate-100 select-none">
                    {step.n}
                  </span>
                  <div className="w-11 h-11 rounded-xl bg-indigo-950/[0.06] flex items-center justify-center mb-5">
                    <Icon className="w-5 h-5 text-indigo-950" />
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 mb-2">{step.title}</h3>
                  <p className="text-slate-500 text-sm leading-relaxed">{step.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ── 5. DUAL DASHBOARD ── */}
      <section ref={addRef} className="bg-white">
        <div className="max-w-7xl mx-auto px-6 sm:px-10 py-20 lg:py-24">
          <div className="max-w-2xl mb-14">
            <div className="hp-el hp-s1"><SectionLabel>Access</SectionLabel></div>
            <h2 className="hp-el hp-s2 text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight text-slate-900">
              Two dashboards, one system
            </h2>
            <p className="hp-el hp-s3 mt-4 text-slate-500 leading-relaxed">
              The person running operations and the person reading the numbers need
              different views of the same data. IMS gives each of them exactly that.
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-5">
            {/* Manager card */}
            <div className="hp-el hp-s4 group rounded-2xl border border-slate-200 bg-white p-8 lg:p-10
                            hover:border-indigo-200 hover:shadow-lg hover:shadow-slate-900/[0.05] transition-all">
              <div className="flex items-center gap-3 mb-1">
                <div className="w-10 h-10 rounded-xl bg-indigo-950/[0.06] flex items-center justify-center">
                  <FiBriefcase className="w-5 h-5 text-indigo-950" />
                </div>
                <h3 className="text-xl font-bold text-slate-900">Store Manager</h3>
              </div>
              <p className="text-slate-400 text-sm mb-7 ml-[52px]">Day-to-day operations</p>
              <ul className="space-y-3">
                {MANAGER_DUTIES.map((d) => (
                  <li key={d} className="flex items-start gap-3 text-slate-600 text-sm">
                    <FiCheckCircle className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                    {d}
                  </li>
                ))}
              </ul>
              <button
                onClick={() => setShowLoginForm(true)}
                className="mt-9 inline-flex items-center gap-2 text-sm font-semibold text-indigo-950 hover:text-indigo-700 transition-colors group/btn"
              >
                Sign in as staff
                <FiArrowRight className="w-4 h-4 group-hover/btn:translate-x-0.5 transition-transform" />
              </button>
            </div>

            {/* Owner card */}
            <div className="hp-el hp-s5 group rounded-2xl border border-slate-200 bg-slate-50/60 p-8 lg:p-10
                            hover:border-indigo-200 hover:shadow-lg hover:shadow-slate-900/[0.05] transition-all">
              <div className="flex items-center gap-3 mb-1">
                <div className="w-10 h-10 rounded-xl bg-indigo-950 flex items-center justify-center">
                  <FiTrendingUp className="w-5 h-5 text-white" />
                </div>
                <h3 className="text-xl font-bold text-slate-900">Business Owner</h3>
              </div>
              <p className="text-slate-400 text-sm mb-7 ml-[52px]">Strategy &amp; oversight</p>
              <ul className="space-y-3">
                {OWNER_DUTIES.map((d) => (
                  <li key={d} className="flex items-start gap-3 text-slate-600 text-sm">
                    <FiCheckCircle className="w-4 h-4 text-indigo-950 shrink-0 mt-0.5" />
                    {d}
                  </li>
                ))}
              </ul>
              <button
                onClick={() => setShowLoginForm(true)}
                className="mt-9 inline-flex items-center gap-2 text-sm font-semibold text-indigo-950 hover:text-indigo-700 transition-colors group/btn"
              >
                Sign in as owner
                <FiArrowRight className="w-4 h-4 group-hover/btn:translate-x-0.5 transition-transform" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ── 6. TRUST ── */}
      <section ref={addRef} className="bg-slate-50 border-t border-slate-200">
        <div className="max-w-7xl mx-auto px-6 sm:px-10 py-20 lg:py-24">
          <div className="max-w-2xl mb-14">
            <div className="hp-el hp-s1"><SectionLabel>Built on</SectionLabel></div>
            <h2 className="hp-el hp-s2 text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight text-slate-900">
              Made for real operations
            </h2>
          </div>

          <div className="grid sm:grid-cols-3 gap-5">
            {TRUST.map((p, i) => {
              const Icon = p.icon;
              return (
                <div
                  key={p.title}
                  className={`hp-el hp-s${i + 1} rounded-2xl border border-slate-200 bg-white p-7
                              hover:border-indigo-200 hover:shadow-lg hover:shadow-slate-900/[0.05] transition-all`}
                >
                  <div className="w-11 h-11 rounded-xl bg-indigo-950/[0.06] flex items-center justify-center mb-5">
                    <Icon className="w-5 h-5 text-indigo-950" />
                  </div>
                  <h3 className="font-bold text-slate-900 mb-2">{p.title}</h3>
                  <p className="text-slate-500 text-sm leading-relaxed">{p.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ── 7. FINAL CTA ── */}
      <section ref={addRef} className="bg-indigo-950 text-white">
        <div className="max-w-7xl mx-auto px-6 sm:px-10 py-20 lg:py-24">
          <div className="hp-el hp-s1 text-center max-w-2xl mx-auto">
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight mb-4">
              Ready to sign in?
            </h2>
            <p className="text-white/60 mb-9">
              Your dashboard is one login away, the system picks the right view
              based on your role.
            </p>
            <button
              onClick={() => setShowLoginForm(true)}
              className="group inline-flex items-center justify-center gap-2 px-8 py-3.5 bg-white text-indigo-950
                         text-sm font-bold rounded-xl hover:bg-slate-100 active:scale-[0.97] transition-all"
            >
              Go to sign in
              <FiArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
            </button>
          </div>
        </div>

        {/* Footer */}
        <div className="border-t border-white/10">
          <div className="max-w-7xl mx-auto px-6 sm:px-10 py-7 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-6 h-6 rounded-full bg-white flex items-center justify-center overflow-hidden">
                <img src="/logo.png" alt="IMS" className="w-4 h-4 object-contain" />
              </div>
              <span className="text-xs text-white/50">
                IMS, Inventory Management System
              </span>
            </div>
            <p className="text-xs text-white/35">© 2026 OAKnORE. All rights reserved.</p>
          </div>
        </div>
      </section>
    </div>
  );
};

export default Login;
