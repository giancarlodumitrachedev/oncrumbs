/* eslint-disable @next/next/no-img-element */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { SITE_CONFIG } from "@/lib/brand";

export const runtime = "nodejs";
export const alt =
  "OnCrumbs: Travel anywhere on crumbs. Flights + hotels, priced together.";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

export default function OpenGraphImage() {
  const roccoBuffer = readFileSync(
    join(process.cwd(), "public", "brand", "favicon-512.png"),
  );
  const roccoDataUri = `data:image/png;base64,${roccoBuffer.toString("base64")}`;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          backgroundColor: "#2D1B3D",
          color: "#FFFFFF",
          padding: "64px 72px",
          fontFamily: "system-ui, -apple-system, sans-serif",
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            maxWidth: "660px",
            height: "100%",
          }}
        >
          <div style={{ display: "flex", alignItems: "flex-end" }}>
            <span
              style={{
                fontSize: "48px",
                fontWeight: 900,
                letterSpacing: "-0.03em",
                lineHeight: 1,
                color: "#FFFFFF",
              }}
            >
              {SITE_CONFIG.name}
            </span>
            <svg
              width="30"
              height="30"
              viewBox="0 0 24 24"
              fill="none"
              style={{ marginLeft: "3px", transform: "translateY(11px)" }}
            >
              <path
                d="M8.5 4.8L20.2 3.8C21.6 3.7 22.1 4.6 21.6 5.9L19.6 11.4C19.2 12.6 18.2 12.9 17.2 12.4L8.2 8.2C7.2 7.7 7.1 6.8 7.4 5.9C7.6 5.2 7.9 4.9 8.5 4.8Z"
                fill="#B8F527"
              />
              <path
                d="M3.4 12.8C3.3 11.9 4.0 11.6 4.8 11.9L6.1 12.4C6.7 12.6 7.1 13.0 7.4 13.6L10.4 18.8C11.0 19.8 10.5 20.6 9.5 20.9L5.2 21.8C4.2 22.0 3.7 21.4 3.6 20.4L3.4 12.8Z"
                fill="#B8F527"
              />
            </svg>
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "20px",
            }}
          >
            <div
              style={{
                fontSize: "68px",
                fontWeight: 900,
                letterSpacing: "-0.03em",
                lineHeight: 1.08,
                color: "#FFFFFF",
              }}
            >
              {SITE_CONFIG.slogan}
            </div>
            <div
              style={{
                fontSize: "28px",
                fontWeight: 500,
                lineHeight: 1.35,
                color: "#F3F1EE",
              }}
            >
              Flights + hotels, priced together. No package traps.
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                backgroundColor: "#B8F527",
                color: "#2D1B3D",
                fontSize: "22px",
                fontWeight: 800,
                padding: "12px 22px",
                borderRadius: "9999px",
              }}
            >
              50+ European cities
            </div>
            <span
              style={{
                fontSize: "22px",
                fontWeight: 600,
                color: "#F3F1EE",
              }}
            >
              oncrumbs.com
            </span>
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            width: "400px",
            height: "400px",
            borderRadius: "32px",
            overflow: "hidden",
            border: "2px solid rgba(255, 255, 255, 0.14)",
          }}
        >
          <img
            src={roccoDataUri}
            alt="Rocco, the OnCrumbs pigeon"
            width={400}
            height={400}
            style={{
              width: "400px",
              height: "400px",
              objectFit: "cover",
            }}
          />
        </div>
      </div>
    ),
    { ...size },
  );
}
