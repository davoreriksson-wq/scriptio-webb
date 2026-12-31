import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  FileCheck2,
  HelpCircle,
  Mail,
  ShieldCheck,
  X,
} from 'lucide-react';

export type InfoModalSection = 'how-it-works' | 'privacy' | 'terms' | 'contact';

interface InfoModalProps {
  isOpen: boolean;
  section: InfoModalSection;
  onChangeSection: (section: InfoModalSection) => void;
  onClose: () => void;
}

const SECTION_TABS: {
  id: InfoModalSection;
  label: string;
  title: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'how-it-works', label: 'Så funkar det', title: 'Så funkar det', icon: HelpCircle },
  { id: 'privacy', label: 'Integritetspolicy', title: 'Integritetspolicy', icon: ShieldCheck },
  { id: 'terms', label: 'Användarvillkor', title: 'Användarvillkor', icon: FileCheck2 },
  { id: 'contact', label: 'Kontakt & Feedback', title: 'Kontakt & Feedback', icon: Mail },
];

const CONTACT_EMAIL = 'davor.eriksson@gmail.com';
const CONTROLLER_NAME = 'Davor Radic Eriksson';

export const InfoModal: React.FC<InfoModalProps> = ({
  isOpen,
  section,
  onChangeSection,
  onClose,
}) => {
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const [copiedEmail, setCopiedEmail] = useState(false);

  // Close on Escape and lock background scroll while open
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    requestAnimationFrame(() => closeButtonRef.current?.focus());

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  // Reset scroll to top when switching between sections
  useEffect(() => {
    if (isOpen && contentRef.current) {
      contentRef.current.scrollTop = 0;
    }
  }, [section, isOpen]);

  if (!isOpen) return null;

  const activeTab = SECTION_TABS.find((tab) => tab.id === section) || SECTION_TABS[0];
  const ActiveIcon = activeTab.icon;

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(CONTACT_EMAIL);
      setCopiedEmail(true);
      window.setTimeout(() => setCopiedEmail(false), 2200);
    } catch {
      // Clipboard API may be unavailable in restricted contexts
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="info-modal-title"
        className="w-full sm:max-w-2xl max-h-[90dvh] flex flex-col rounded-t-[28px] sm:rounded-[28px] bg-[var(--md-surface-container-high)] text-[var(--md-on-surface)] border border-[var(--md-outline-variant)]/60 shadow-2xl overflow-hidden"
      >
        {/* Pinned Modal Header */}
        <div className="shrink-0 px-5 sm:px-6 pt-5 pb-3 border-b border-[var(--md-outline-variant)]/60 space-y-3.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] flex items-center justify-center shrink-0">
                <ActiveIcon className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2
                  id="info-modal-title"
                  className="font-headline text-lg sm:text-xl leading-tight tracking-tight text-[var(--md-on-surface)] truncate"
                >
                  {activeTab.title}
                </h2>
                <p className="text-[11px] text-[var(--md-on-surface-variant)]">
                  Scriptio · Användarinformation och transparens
                </p>
              </div>
            </div>

            <button
              ref={closeButtonRef}
              type="button"
              onClick={onClose}
              aria-label="Stäng fönster"
              title="Stäng (Esc)"
              className="min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-highest)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)] transition-colors shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Interactive Section Switcher */}
          <nav
            aria-label="Informationsavsnitt"
            className="flex items-center gap-1 overflow-x-auto pb-0.5 -mx-1 px-1"
          >
            {SECTION_TABS.map((tab) => {
              const isSelected = tab.id === section;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-current={isSelected ? 'page' : undefined}
                  onClick={() => onChangeSection(tab.id)}
                  className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)] ${
                    isSelected
                      ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                      : 'text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-highest)]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Scrollable Modal Body */}
        <div
          ref={contentRef}
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 sm:px-6 py-5 space-y-6 text-xs sm:text-[13px] leading-relaxed text-[var(--md-on-surface)]"
        >
          {section === 'how-it-works' && (
            <>
              <p className="text-[var(--md-on-surface-variant)]">
                Scriptio är en arbetsyta för att skriva filmmanus i branschstandard, utforma
                titelsidor och skissa storyboards – allt på samma plats, både offline och synkat
                mellan dina enheter.
              </p>

              {/* 3 enkla steg */}
              <section className="space-y-3" aria-labelledby="how-steps-heading">
                <h3
                  id="how-steps-heading"
                  className="font-headline text-sm sm:text-base text-[var(--md-on-surface)]"
                >
                  Kom igång i 3 enkla steg
                </h3>
                <ol className="space-y-2.5">
                  <li className="p-3.5 rounded-2xl bg-[var(--md-surface-card)] border border-[var(--md-outline-variant)]/50">
                    <div className="font-headline text-xs sm:text-sm text-[var(--md-on-surface)]">
                      01. Skapa ett manus eller en storyboard
                    </div>
                    <p className="mt-1 text-[var(--md-on-surface-variant)]">
                      Tryck på plusknappen nere till höger för att starta ett nytt manus, skapa en
                      storyboard eller importera en befintlig Final Draft (.fdx)- eller
                      Fountain-fil.
                    </p>
                  </li>
                  <li className="p-3.5 rounded-2xl bg-[var(--md-surface-card)] border border-[var(--md-outline-variant)]/50">
                    <div className="font-headline text-xs sm:text-sm text-[var(--md-on-surface)]">
                      02. Skriv, skissa och koppla ihop scener
                    </div>
                    <p className="mt-1 text-[var(--md-on-surface-variant)]">
                      Använd kortkommandon (t.ex. Tab, Enter och Alt+1–7), smarta förslag på nästa
                      steg, visuell titelsida och scenlängd i minuter. Koppla scener direkt till
                      bilder i din storyboard.
                    </p>
                  </li>
                  <li className="p-3.5 rounded-2xl bg-[var(--md-surface-card)] border border-[var(--md-outline-variant)]/50">
                    <div className="font-headline text-xs sm:text-sm text-[var(--md-on-surface)]">
                      03. Spara, synka och exportera
                    </div>
                    <p className="mt-1 text-[var(--md-on-surface-variant)]">
                      Ditt arbete sparas automatiskt lokalt i webbläsaren. Logga in med Google om du
                      vill synka mellan dator och mobil, och exportera färdiga manus eller
                      storyboards till PDF, .FDX eller .Fountain.
                    </p>
                  </li>
                </ol>
              </section>

              {/* 3 konkreta exempel */}
              <section className="space-y-3" aria-labelledby="how-examples-heading">
                <h3
                  id="how-examples-heading"
                  className="font-headline text-sm sm:text-base text-[var(--md-on-surface)]"
                >
                  3 konkreta exempel på hur du kan använda Scriptio
                </h3>
                <ul className="space-y-2.5">
                  <li className="p-3.5 rounded-2xl bg-[var(--md-surface-card)] border border-[var(--md-outline-variant)]/50">
                    <div className="font-bold text-[var(--md-on-surface)]">
                      Skriva kortfilms- eller långfilmsmanus
                    </div>
                    <p className="mt-1 text-[var(--md-on-surface-variant)]">
                      Bygg scener i korrekt Courier-format, håll koll på karaktärer och platser i
                      översiktspanelen och exportera en tryckfärdig PDF med titelsida.
                    </p>
                  </li>
                  <li className="p-3.5 rounded-2xl bg-[var(--md-surface-card)] border border-[var(--md-outline-variant)]/50">
                    <div className="font-bold text-[var(--md-on-surface)]">
                      Planera bildmanus (storyboard) inför inspelning
                    </div>
                    <p className="mt-1 text-[var(--md-on-surface-variant)]">
                      Skissa bildutsnitt direkt på skärmen, ange kameravinkel, objektiv och
                      bildlängd och länka varje bild till rätt scen i manuset.
                    </p>
                  </li>
                  <li className="p-3.5 rounded-2xl bg-[var(--md-surface-card)] border border-[var(--md-outline-variant)]/50">
                    <div className="font-bold text-[var(--md-on-surface)]">
                      Beräkna speltid och strukturera scener
                    </div>
                    <p className="mt-1 text-[var(--md-on-surface-variant)]">
                      Växla till Beat Board-korten för att flytta om scener, sätt minuter per scen
                      och följ total beräknad speltid i sidopanelens statistik.
                    </p>
                  </li>
                </ul>
              </section>

              {/* Att tänka på */}
              <section
                aria-labelledby="how-notice-heading"
                className="p-4 rounded-2xl bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)]/70 space-y-1.5"
              >
                <h3
                  id="how-notice-heading"
                  className="font-headline text-xs sm:text-sm text-[var(--md-on-surface)]"
                >
                  Bra att tänka på
                </h3>
                <p className="text-[var(--md-on-surface-variant)]">
                  Granska alltid dina texter, exporter och eventuella AI-genererade förslag innan de
                  används i skarpa sammanhang. Skicka aldrig in känsliga personuppgifter (till
                  exempel personnummer, hälsouppgifter, lösenord eller hemlig företagsinformation).
                </p>
              </section>
            </>
          )}

          {section === 'privacy' && (
            <>
              <p className="text-[var(--md-on-surface-variant)]">
                Din integritet är viktig. Här förklarar vi på ett enkelt sätt vilka uppgifter som
                hanteras när du använder Scriptio, varför de behandlas och vilka rättigheter du har
                enligt GDPR.
              </p>

              <section className="space-y-2">
                <h3 className="font-headline text-sm sm:text-base text-[var(--md-on-surface)]">
                  Ansvarig för behandlingen
                </h3>
                <p className="text-[var(--md-on-surface-variant)]">
                  Personuppgiftsansvarig är <strong className="text-[var(--md-on-surface)]">{CONTROLLER_NAME}</strong>.
                  Vid frågor om integritet eller dataskydd når du oss på{' '}
                  <a
                    href={`mailto:${CONTACT_EMAIL}`}
                    className="font-bold text-[var(--md-primary)] underline underline-offset-2 hover:opacity-85"
                  >
                    {CONTACT_EMAIL}
                  </a>
                  .
                </p>
              </section>

              <section className="space-y-2">
                <h3 className="font-headline text-sm sm:text-base text-[var(--md-on-surface)]">
                  Google-inloggning och vilka uppgifter som hanteras
                </h3>
                <p className="text-[var(--md-on-surface-variant)]">
                  Appen använder <strong className="text-[var(--md-on-surface)]">Google-inloggning</strong>{' '}
                  (Firebase Authentication) för att ge åtkomst till ditt konto och synka projekt
                  mellan enheter. När du använder tjänsten hanteras följande uppgifter:
                </p>
                <ul className="list-disc pl-5 space-y-1.5 text-[var(--md-on-surface-variant)]">
                  <li>
                    <strong className="text-[var(--md-on-surface)]">Kontouppgifter:</strong> Namn,
                    e-postadress, profilbild och tekniskt användar-ID från ditt Google-konto.
                  </li>
                  <li>
                    <strong className="text-[var(--md-on-surface)]">Användarinnehåll:</strong>{' '}
                    Manus, titelsidor, storyboards, anteckningar samt eventuella texter och promptar
                    som du skickar in i appen.
                  </li>
                  <li>
                    <strong className="text-[var(--md-on-surface)]">Lokal lagring:</strong> Om du
                    använder appen utan inloggning lagras dina projekt och temainställningar lokalt
                    i din webbläsare.
                  </li>
                </ul>
              </section>

              <section className="space-y-2">
                <h3 className="font-headline text-sm sm:text-base text-[var(--md-on-surface)]">
                  AI-bearbetning och tredjepartstjänster
                </h3>
                <p className="text-[var(--md-on-surface-variant)]">
                  Innehåll och förfrågningar i tjänsten kan bearbetas av AI- och molntjänster från{' '}
                  <strong className="text-[var(--md-on-surface)]">Google Gemini / Google AI Studio</strong>{' '}
                  samt lagras säkert i Google Firebase (Firestore) när du är inloggad. Vi{' '}
                  <strong className="text-[var(--md-on-surface)]">säljer aldrig vidare din data</strong>{' '}
                  och delar den inte med obehöriga tredje parter för marknadsföring.
                </p>
              </section>

              <section className="space-y-2">
                <h3 className="font-headline text-sm sm:text-base text-[var(--md-on-surface)]">
                  Dina rättigheter enligt GDPR och radering av data
                </h3>
                <p className="text-[var(--md-on-surface-variant)]">
                  Du har rätt att begära tillgång till de uppgifter vi har om dig, få felaktiga
                  uppgifter rättade samt begära att ditt konto och all tillhörande data raderas. Du
                  kan själv ta bort enskilda projekt direkt i appen, eller kontakta oss på{' '}
                  <a
                    href={`mailto:${CONTACT_EMAIL}`}
                    className="font-bold text-[var(--md-primary)] underline underline-offset-2 hover:opacity-85"
                  >
                    {CONTACT_EMAIL}
                  </a>{' '}
                  så hjälper vi dig att radera din data så snabbt som möjligt.
                </p>
              </section>
            </>
          )}

          {section === 'terms' && (
            <>
              <p className="text-[var(--md-on-surface-variant)]">
                Genom att använda Scriptio godkänner du dessa enkla användarvillkor. De finns till
                för att hålla tjänsten trygg, tydlig och användbar för alla.
              </p>

              <section className="space-y-2">
                <h3 className="font-headline text-sm sm:text-base text-[var(--md-on-surface)]">
                  1. Tillåten användning
                </h3>
                <p className="text-[var(--md-on-surface-variant)]">
                  Du får inte använda tjänsten för att skapa, lagra eller sprida olagligt,
                  kränkande eller skadligt innehåll, göra intrång i andras upphovsrätt eller
                  försöka missbruka, störa eller kringgå tjänstens tekniska begränsningar.
                </p>
              </section>

              <section className="space-y-2">
                <h3 className="font-headline text-sm sm:text-base text-[var(--md-on-surface)]">
                  2. Tjänsten tillhandahålls ”i befintligt skick”
                </h3>
                <p className="text-[var(--md-on-surface-variant)]">
                  Appen tillhandahålls i befintligt skick utan garantier för att den alltid är
                  felfri eller tillgänglig utan avbrott. Tänk på att regelbundet exportera viktiga
                  manus och storyboards som säkerhetskopia.
                </p>
              </section>

              <section className="space-y-2">
                <h3 className="font-headline text-sm sm:text-base text-[var(--md-on-surface)]">
                  3. AI-genererat innehåll och ansvar
                </h3>
                <p className="text-[var(--md-on-surface-variant)]">
                  Eventuella AI-genererade svar, texter eller förslag kan innehålla felaktigheter
                  och ska alltid granskas av dig. Innehållet utgör inte och ersätter aldrig
                  professionell rådgivning inom exempelvis juridik, hälsa, medicin eller ekonomi.
                </p>
              </section>

              <section className="space-y-2">
                <h3 className="font-headline text-sm sm:text-base text-[var(--md-on-surface)]">
                  4. Ändringar i funktioner och kvoter
                </h3>
                <p className="text-[var(--md-on-surface-variant)]">
                  {CONTROLLER_NAME} kan löpande uppdatera, ändra eller begränsa funktioner,
                  lagringsutrymme och användningskvoter i tjänsten. Vid frågor om villkoren är du
                  välkommen att mejla{' '}
                  <a
                    href={`mailto:${CONTACT_EMAIL}`}
                    className="font-bold text-[var(--md-primary)] underline underline-offset-2 hover:opacity-85"
                  >
                    {CONTACT_EMAIL}
                  </a>
                  .
                </p>
              </section>
            </>
          )}

          {section === 'contact' && (
            <>
              <p className="text-[var(--md-on-surface-variant)]">
                Har du frågor, hittat en bugg, vill ge feedback eller vill begära radering av ditt
                konto och din data enligt GDPR? Hör gärna av dig!
              </p>

              <section className="p-4 sm:p-5 rounded-2xl bg-[var(--md-surface-card)] border border-[var(--md-outline-variant)]/60 space-y-3.5">
                <div>
                  <div className="text-[11px] text-[var(--md-on-surface-variant)]">
                    E-post för support, feedback och GDPR-ärenden
                  </div>
                  <div className="mt-1 font-headline text-base sm:text-lg text-[var(--md-on-surface)] break-all">
                    {CONTACT_EMAIL}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={`mailto:${CONTACT_EMAIL}?subject=Scriptio%20-%20Fr%C3%A5ga%20eller%20feedback`}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-[var(--md-primary)] text-[var(--md-on-primary)] text-xs font-bold inline-flex items-center gap-2 hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)] transition-opacity"
                  >
                    <Mail className="w-4 h-4 shrink-0" />
                    <span>Skicka e-post</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => void handleCopyEmail()}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-[var(--md-surface-container)] hover:bg-[var(--md-surface-container-highest)] text-xs font-bold text-[var(--md-on-surface)] inline-flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)] transition-colors"
                  >
                    {copiedEmail ? (
                      <>
                        <Check className="w-4 h-4 text-[var(--md-primary)] shrink-0" />
                        <span>Kopierad</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4 text-[var(--md-on-surface-variant)] shrink-0" />
                        <span>Kopiera adress</span>
                      </>
                    )}
                  </button>
                </div>
              </section>

              <section className="space-y-2">
                <h3 className="font-headline text-sm sm:text-base text-[var(--md-on-surface)]">
                  Vad du kan kontakta oss om
                </h3>
                <ul className="list-disc pl-5 space-y-1.5 text-[var(--md-on-surface-variant)]">
                  <li>Frågor om hur appen fungerar eller förslag på nya funktioner.</li>
                  <li>Felrapporter och buggar (beskriv gärna vilken enhet och webbläsare du använder).</li>
                  <li>Begäran om registerutdrag eller radering av konto och sparad data enligt GDPR.</li>
                </ul>
              </section>

              <p className="text-[11px] text-[var(--md-on-surface-variant)]">
                Ansvarig utgivare / personuppgiftsansvarig: {CONTROLLER_NAME}
              </p>
            </>
          )}
        </div>

        {/* Pinned Accessible Footer with Clear Close Button */}
        <div className="shrink-0 px-5 sm:px-6 py-3.5 border-t border-[var(--md-outline-variant)]/60 bg-[var(--md-surface-container-high)] flex items-center justify-between gap-3">
          <span className="text-[11px] text-[var(--md-on-surface-variant)]">
            Tryck Esc för att stänga
          </span>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-5 py-2 rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] text-xs font-bold hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--md-surface-container-high)] transition-opacity"
          >
            Stäng
          </button>
        </div>
      </div>
    </div>
  );
};
