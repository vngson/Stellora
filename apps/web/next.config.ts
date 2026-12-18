import type { NextConfig } from "next";
const config: NextConfig = {
  devIndicators: false,
  distDir: process.env.STELLORA_TEST ? ".next-test" : ".next",
};
export default config;
