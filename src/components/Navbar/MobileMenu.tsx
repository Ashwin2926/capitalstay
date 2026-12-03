import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { MouseEvent as ReactMouseEvent, Ref } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronDown, Mail, Phone, X } from "lucide-react";
import { FaWhatsapp } from "react-icons/fa";
import { prefetchStays } from "../lib/hostaway";

export type NavKey =
  | "home"
  | "stays"
  | "propertyManagement"
  | "furnishingSolutions"
  | "ourStory"
  | "clientReviews"
  | "meetTheTeam"
  | "airportTransfer"
  | "maidServices"
  | "carRental"
  | "privateChef"
  | "yatchRentals";

type SubItem = { label: string; sub?: string } & ({ key: NavKey } | { action: "list" } | { href: string });

const SECTIONS: { id: string; label: string; items: SubItem[] }[] = [
  {
    id: "landlord",
    label: "Landlord Services",
    items: [
      { label: "Property Management", sub: "DTCM-licensed, maximised returns", key: "propertyManagement" },
      { label: "Furnishing & Design", sub: "Bespoke holiday-home interiors", key: "furnishingSolutions" },
      { label: "List Your Property", sub: "Get a free income estimate", action: "list" },
      { label: "Owner Login", sub: "Your performance dashboard", href: "https://dashboard.hostaway.com/login" },
    ],
  },
  {
    id: "guest",
    label: "Guest Services",
    items: [
      { label: "Airport Transfer", key: "airportTransfer" },
      { label: "Maid Services", key: "maidServices" },
      { label: "Car Rental", key: "carRental" },
      { label: "Private Chef", key: "privateChef" },
      { label: "Yacht Rentals", key: "yatchRentals" },
    ],
  },
  {
    id: "about",
    label: "About",
    items: [
      { label: "Our Story", key: "ourStory" },
      { label: "Client Reviews", key: "clientReviews" },
      { label: "Meet the Team", key: "meetTheTeam" },
    ],
  },
];

type Props = {
  open: boolean;
  panelRef: Ref<HTMLDivElement>;
  currentPath: string;
  onClose: () => void;
  onNavigate: (e: ReactMouseEvent, key: NavKey) => void;
  onListProperty: (e: ReactMouseEvent) => void;
};

/** Full-screen, app-style menu for phones and tablets. Desktop keeps the inline menu. */
export default function MobileMenu({ open, panelRef, currentPath, onClose, onNavigate, onListProperty }: Props) {
  const reduce = useReducedMotion();
  // Portal to <body>: the header uses backdrop-blur, which would trap a fixed panel inside its 64px bar.
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-label="Menu"
          className="fixed inset-0 z-[10001] flex flex-col bg-slate-950 text-white lg:hidden"
          initial={reduce ? { opacity: 0 } : { opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduce ? { opacity: 0 } : { opacity: 0, y: -12 }}
          transition={{ duration: reduce ? 0.01 : 0.25, ease: "easeOut" }}
        >
          <MenuBody currentPath={currentPath} onClose={onClose} onNavigate={onNavigate} onListProperty={onListProperty} />
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}

function MenuBody({ currentPath, onClose, onNavigate, onListProperty }: Omit<Props, "open" | "panelRef">) {
  const reduce = useReducedMotion();
  const closeRef = useRef<HTMLButtonElement>(null);
  const activeSection =
    currentPath.startsWith("landlord-services") ? "landlord" : currentPath.startsWith("services") ? "guest" : currentPath === "team" ? "about" : null;
  const [expanded, setExpanded] = useState<string | null>(activeSection);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const isActive = (key: NavKey) =>
    (key === "home" && currentPath === "") ||
    (key === "stays" && (currentPath === "stays" || currentPath.startsWith("stays/"))) ||
    (key === "propertyManagement" && currentPath === "landlord-services/property-management") ||
    (key === "furnishingSolutions" && currentPath === "landlord-services/furnishing-solutions") ||
    (key === "meetTheTeam" && currentPath === "team");

  const stagger = (i: number) =>
    reduce ? {} : { initial: { opacity: 0, y: 8 }, animate: { opacity: 1, y: 0 }, transition: { delay: 0.05 + i * 0.04, duration: 0.3 } };

  const row = "flex w-full items-center justify-between gap-4 py-4 text-left font-display text-[1.75rem] font-medium leading-tight";

  return (
    <>
      {/* Top bar mirrors the site header */}
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/10 px-4">
        <a href="/" onClick={(e) => onNavigate(e, "home")} aria-label="Capital Stay UAE Homepage">
          <img src="/assets/logo_white_tight.webp" alt="Capital Stay UAE Holiday Homes" className="h-7 w-auto" />
        </a>
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label="Close menu"
          className="grid h-11 w-11 place-items-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20"
        >
          <X className="h-5 w-5" aria-hidden />
        </button>
      </div>

      <nav aria-label="Main" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pb-6 pt-2">
        <ul className="divide-y divide-white/10">
          {(
            [
              { key: "home", label: "Home" },
              { key: "stays", label: "Book a Stay" },
            ] as const
          ).map((item, i) => (
            <motion.li key={item.key} {...stagger(i)}>
              <a
                href={item.key === "home" ? "/" : "/stays"}
                onClick={(e) => onNavigate(e, item.key)}
                onTouchStart={item.key === "stays" ? prefetchStays : undefined}
                aria-current={isActive(item.key) ? "page" : undefined}
                className={`${row} no-underline ${isActive(item.key) ? "text-white" : "text-white/85"}`}
              >
                <span className="flex items-center gap-3">
                  {item.label}
                  {isActive(item.key) && <span className="h-1.5 w-1.5 rounded-full bg-blue-400" aria-hidden />}
                </span>
              </a>
            </motion.li>
          ))}

          {SECTIONS.map((section, i) => {
            const isOpen = expanded === section.id;
            return (
              <motion.li key={section.id} {...stagger(i + 2)}>
                <button
                  type="button"
                  onClick={() => setExpanded(isOpen ? null : section.id)}
                  aria-expanded={isOpen}
                  aria-controls={`menu-${section.id}`}
                  className={`${row} ${activeSection === section.id ? "text-white" : "text-white/85"}`}
                >
                  <span className="flex items-center gap-3">
                    {section.label}
                    {activeSection === section.id && <span className="h-1.5 w-1.5 rounded-full bg-blue-400" aria-hidden />}
                  </span>
                  <ChevronDown className={`h-5 w-5 shrink-0 text-white/60 transition-transform duration-300 ${isOpen ? "rotate-180" : ""}`} aria-hidden />
                </button>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.ul
                      id={`menu-${section.id}`}
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: reduce ? 0.01 : 0.25, ease: "easeOut" }}
                      className="overflow-hidden"
                    >
                      <div className="mb-4 space-y-1 border-l border-white/15 pl-4">
                        {section.items.map((item) => {
                          const active = "key" in item && isActive(item.key);
                          const content = (
                            <>
                              <span className={`block text-base font-medium ${active ? "text-white" : "text-white/90"}`}>{item.label}</span>
                              {item.sub && <span className="mt-0.5 block text-sm text-white/50">{item.sub}</span>}
                            </>
                          );
                          const cls = `block rounded-xl px-3 py-2.5 no-underline transition-colors hover:bg-white/5 active:bg-white/10 ${active ? "bg-white/10" : ""}`;
                          return (
                            <li key={item.label}>
                              {"href" in item ? (
                                <a href={item.href} className={cls} target="_blank" rel="noopener noreferrer">
                                  {content}
                                </a>
                              ) : "action" in item ? (
                                <a href="#list-property" onClick={onListProperty} className={cls}>
                                  {content}
                                </a>
                              ) : (
                                <a href="#" onClick={(e) => onNavigate(e, item.key)} aria-current={active ? "page" : undefined} className={cls}>
                                  {content}
                                </a>
                              )}
                            </li>
                          );
                        })}
                      </div>
                    </motion.ul>
                  )}
                </AnimatePresence>
              </motion.li>
            );
          })}
        </ul>
      </nav>

      {/* Primary action + contact, always in reach of the thumb */}
      <div className="shrink-0 border-t border-white/10 px-6 pt-4" style={{ paddingBottom: "max(1rem, env(safe-area-inset-bottom))" }}>
        <a
          href="/stays"
          onClick={(e) => onNavigate(e, "stays")}
          onTouchStart={prefetchStays}
          className="flex h-12 w-full items-center justify-center rounded-2xl bg-white text-base font-semibold text-slate-900 no-underline transition-colors hover:bg-white/90"
        >
          Book a Stay
        </a>
        <div className="mt-3 grid grid-cols-3 gap-2">
          <Contact href="https://wa.me/971547047913" label="WhatsApp" external>
            <FaWhatsapp className="h-4 w-4" aria-hidden />
          </Contact>
          <Contact href="tel:+971547047913" label="Call">
            <Phone className="h-4 w-4" aria-hidden />
          </Contact>
          <Contact href="mailto:hellodubai@capitalstayuae.com" label="Email">
            <Mail className="h-4 w-4" aria-hidden />
          </Contact>
        </div>
      </div>
    </>
  );
}

function Contact({ href, label, external, children }: { href: string; label: string; external?: boolean; children: React.ReactNode }) {
  return (
    <a
      href={href}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      className="flex h-11 items-center justify-center gap-2 rounded-xl border border-white/15 text-sm font-medium text-white/90 no-underline transition-colors hover:bg-white/5"
    >
      {children}
      {label}
    </a>
  );
}
