const verify = process.env.BLOG_STUDIO_VERIFY === "1"
export const studio = verify ? "http://127.0.0.1:3110" : "http://127.0.0.1:3100"
export const reader = verify ? "http://127.0.0.1:4332" : "http://127.0.0.1:4322"
