import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["127.0.0.1"],
  // Bài học là file Markdown đọc lúc chạy: phải nằm trong gói hàm khi triển khai trên Vercel
  outputFileTracingIncludes: {
    "/skills": ["./src/content/learn/**"],
    "/skills/[slug]": ["./src/content/learn/**"],
  },
  // Service worker nhắc học: luôn tải bản mới nhất
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
    ];
  },
};

export default nextConfig;
