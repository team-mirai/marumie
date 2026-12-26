export const CACHE_REVALIDATE_SECONDS = process.env.VERCEL_ENV === "production" ? 3600 : 10;

export const RESEARCH_FUND_CACHE_TAG = "research-fund-page-data";
