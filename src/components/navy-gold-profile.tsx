import type { ReactNode } from "react";

type DetailRow = { icon: IconKey; label: string; value: string };
type SectionRow = { label: string; value: string };

type IconKey =
  | "calendar"
  | "user"
  | "heart"
  | "ruler"
  | "mosque"
  | "star"
  | "users"
  | "cap"
  | "briefcase"
  | "pin"
  | "house"
  | "family"
  | "target"
  | "phone"
  | "mail"
  | "globe";

function NgpIcon({ name, className = "ngp-ico" }: { name: IconKey; className?: string }) {
  const paths: Record<IconKey, ReactNode> = {
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></>,
    user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
    heart: <path d="M20.8 5.6a5 5 0 0 0-7.1 0L12 7.3l-1.7-1.7a5 5 0 0 0-7.1 7.1L12 21l8.8-8.3a5 5 0 0 0 0-7.1z" />,
    ruler: <><path d="M4 20 20 4" /><path d="m7 17 2 2M10 14l2 2M13 11l2 2M16 8l2 2" /></>,
    mosque: <><path d="M12 3c2 2 4 3 4 6H8c0-3 2-4 4-6z" /><path d="M5 21v-7a7 7 0 0 1 14 0v7M3 21h18M10 21v-4a2 2 0 0 1 4 0v4" /></>,
    star: <path d="m12 3 2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.7 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z" />,
    users: <><circle cx="9" cy="8" r="3.5" /><path d="M2 21a7 7 0 0 1 14 0" /><path d="M16 4.5a3.5 3.5 0 0 1 0 7M17 14.5a6.5 6.5 0 0 1 5 6.5" /></>,
    cap: <><path d="m2 9 10-5 10 5-10 5z" /><path d="M6 11.5V17c3 3 9 3 12 0v-5.5M22 9v6" /></>,
    briefcase: <><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18" /></>,
    pin: <><path d="M12 21s7-5.5 7-11a7 7 0 1 0-14 0c0 5.5 7 11 7 11z" /><circle cx="12" cy="10" r="2.5" /></>,
    house: <><path d="m3 11 9-8 9 8" /><path d="M5 10v10h14V10M10 20v-5h4v5" /></>,
    family: <><circle cx="8" cy="8" r="3" /><circle cx="16" cy="8" r="3" /><path d="M2.5 20a5.5 5.5 0 0 1 11 0M10.5 20a5.5 5.5 0 0 1 11 0" /></>,
    target: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1.5" /></>,
    phone: <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z" />,
    mail: <><rect x="2" y="4" width="20" height="16" rx="2" /><path d="m22 7-10 5L2 7" /></>,
    globe: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18" /></>,
  };
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      {paths[name]}
    </svg>
  );
}

export type NavyGoldProfileProps = {
  name: string;
  profession?: string | null;
  photoUrl?: string | null;
  initials: string;
  details: DetailRow[];
  location: SectionRow[];
  family: SectionRow[];
  requirements?: string | null;
  about?: string | null;
  profileCode?: string | null;
};

/**
 * "Navy Gold" profile card template. Hidden on screen and printed only when the
 * admin selects it in the PDF template picker (body.profile-template-navy).
 */
export default function NavyGoldProfile({
  name,
  profession,
  photoUrl,
  initials,
  details,
  location,
  family,
  requirements,
  about,
  profileCode,
}: NavyGoldProfileProps) {
  const detailRows = details.filter((d) => d.value);
  const aboutText = (about || "").trim();
  const reqText = (requirements || "").trim();

  return (
    <article className="navy-profile-sheet" dir="ltr">
      <div className="ngp-frame">
        <div className="ngp-top">
          <div className="ngp-photo-wrap">
            {photoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photoUrl} alt="" className="ngp-photo" />
            ) : (
              <div className="ngp-photo ngp-photo-empty">
                <span>{initials || "Z"}</span>
              </div>
            )}
          </div>

          <div className="ngp-main">
            <h1 className="ngp-name">{name}</h1>
            <div className="ngp-divider"><span /></div>
            {profession && <p className="ngp-prof">{profession}</p>}
            {profileCode && <p className="ngp-code">Profile Code: {profileCode}</p>}
            <ul className="ngp-details">
              {detailRows.map((row) => (
                <li key={row.label} className="ngp-detail-row">
                  <span className="ngp-icon-wrap"><NgpIcon name={row.icon} /></span>
                  <span className="ngp-detail-label">{row.label}</span>
                  <span className="ngp-colon">:</span>
                  <span className="ngp-detail-value">{row.value}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="ngp-cards">
          <section className="ngp-card">
            <div className="ngp-card-head"><NgpIcon name="pin" className="ngp-head-ico" /> Location</div>
            <div className="ngp-card-body">
              {location.filter((l) => l.value).map((l) => (
                <div key={l.label} className="ngp-card-item">
                  <span className="ngp-card-label">{l.label}</span>
                  <span className="ngp-card-value">{l.value}</span>
                </div>
              ))}
              {location.every((l) => !l.value) && <div className="ngp-card-item"><span className="ngp-card-value">—</span></div>}
            </div>
          </section>

          <section className="ngp-card">
            <div className="ngp-card-head"><NgpIcon name="family" className="ngp-head-ico" /> Family Details</div>
            <div className="ngp-card-body">
              {family.filter((f) => f.value).map((f) => (
                <div key={f.label} className="ngp-card-item">
                  <span className="ngp-card-label">{f.label}</span>
                  <span className="ngp-card-value">{f.value}</span>
                </div>
              ))}
              {family.every((f) => !f.value) && <div className="ngp-card-item"><span className="ngp-card-value">—</span></div>}
            </div>
          </section>

          <section className="ngp-card">
            <div className="ngp-card-head"><NgpIcon name="target" className="ngp-head-ico" /> Requirements</div>
            <div className="ngp-card-body">
              {reqText ? (
                <p className="ngp-card-text">{reqText}</p>
              ) : (
                <div className="ngp-card-item"><span className="ngp-card-value">—</span></div>
              )}
            </div>
          </section>
        </div>

        <div className="ngp-bottom">
          <div className="ngp-about">
            <div className="ngp-bottom-head"><NgpIcon name="user" className="ngp-head-ico" /> About Me</div>
            <p className="ngp-about-text">{aboutText || "—"}</p>
          </div>

          <div className="ngp-emblem">
            <span>{initials || "Z"}</span>
          </div>

          <div className="ngp-contact">
            <div className="ngp-bottom-head"><NgpIcon name="phone" className="ngp-head-ico" /> Contact</div>
            <div className="ngp-contact-row"><NgpIcon name="globe" className="ngp-contact-ico" /><span>zoujj.com</span></div>
            <div className="ngp-contact-row"><NgpIcon name="mail" className="ngp-contact-ico" /><span>contact@zoujj.com</span></div>
            <div className="ngp-contact-row"><NgpIcon name="phone" className="ngp-contact-ico" /><span>+92 333 4685684</span></div>
          </div>
        </div>

        <div className="ngp-tagline">
          <NgpIcon name="heart" className="ngp-heart" />
          <span>Looking for a compatible life partner to share a beautiful journey of life.</span>
        </div>
      </div>
    </article>
  );
}
