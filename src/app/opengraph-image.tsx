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
              width="24"
              height="24"
              viewBox="0 0 12 12"
              fill="none"
              style={{ marginLeft: "6px", marginBottom: "2px" }}
            >
              <rect
                x="1.2"
                y="5.8"
                width="4.3"
                height="4.3"
                rx="1.1"
                transform="rotate(-14 3.35 7.95)"
                fill="#B8F527"
              />
              <circle cx="9.1" cy="3.9" r="1.8" fill="#B8F527" />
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
