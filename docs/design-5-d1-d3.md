# Design 5.0 – D1–D3 (approval prototype)

Preview only: /design-preview/. No production app, session, Supabase, OTP, school or PWA logic modified. No external fonts or tracking, form data memory-only. Actual existing brand SVG and companion assets. DM Sans and Nunito from Google Fonts under SIL OFL; license text adjacent. Design system tokens scoped to this prototype. Public landing includes parent and child use cases, direct no-account plan entry and existing child-app link. Sign-in and signup are explicitly simulated; OTP 123456, returning user bypasses family setup, add first/multiple children, default family name concept. Existing invitations, school coverage, account migration, OTP delivery and accessibility to be verified during actual implementation. Do not merge this prototype as the live landing. D5/D6 screens are illustrative, not implemented. No 'free' pricing assertion. Review at 320, 390, 768, 1024 and 1440px, keyboard and reduced motion before approval.

## Implementation after concept selection
Concept 1: custom vector wordmark and S-dot monogram. Shared icon across parent, child, admin and drift, both manifests, touch icon and legacy child PNGs. Real landing uses Nordic Play design and existing routing. Explicit signup creates default Min familie after verified OTP only if no invitation and no existing family. Manual fallback retained. Existing account settings remain in native dialog; onboarding is full-height on mobile. No schema change. Existing email templates without a logo not changed. Review with test fixtures before merge.

### D2–D3 modal correction
Both landing CTAs open native dialogs with visible dimmed landing, responsive bounded size, and keyboard dismissal. Guest school/grade controls are temporarily moved into one dialog; no school selection is persisted and no navigation is recorded until a grade is selected. Existing in-app school switching remains unchanged.

### Landing simplification
Removed public standalone child-app link and local-only acquisition disclosure. Keep signup and guest school plan as the two entry choices. QR instructions live in the child product section. Existing local profiles, saved routes, imports, child pairing, and PWA URLs remain supported; browser fixtures exercise retained local routes directly.
