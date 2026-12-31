export const THEME_STORAGE_KEY = "theme"

export const THEME_INIT_SCRIPT = `
(function () {
  try {
    var path = window.location.pathname;
    var readerTheme = path.startsWith("/interact/")
      ? new URLSearchParams(window.location.search).get("theme")
      : (path === "/dashboard" || path.startsWith("/dashboard/") || path.startsWith("/admin/") ||
        path === "/auth/login" || path === "/auth/reset-password") && localStorage.getItem("suzi:theme");
    var savedTheme = readerTheme === "night" ? "dark" :
      readerTheme === "day" ? "light" : localStorage.getItem("${THEME_STORAGE_KEY}");
    var prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    var isDark = savedTheme === "dark" || (savedTheme !== "light" && prefersDark);
    document.documentElement.classList.toggle("dark", isDark);
    document.documentElement.style.colorScheme = isDark ? "dark" : "light";
  } catch (_) {}
})();`
