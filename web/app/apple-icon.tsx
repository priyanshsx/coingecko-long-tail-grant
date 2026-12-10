import { ImageResponse } from "next/og";

// Home-screen icon: the logo mark, full-bleed (iOS rounds the corners itself)
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "linear-gradient(135deg, #6ee7b7, #14b8a6)" }}>
        <svg viewBox="0 0 32 32" width="180" height="180">
          <path d="M7 22.5 L12.5 16 L16.5 19 L24.5 9.5" fill="none" stroke="#04120d" strokeWidth="2.6"
            strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="24.5" cy="9.5" r="2.4" fill="#04120d" />
        </svg>
      </div>
    ),
    size,
  );
}
