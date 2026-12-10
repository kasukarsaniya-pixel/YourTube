
import { useEffect, useState } from "react";
import Header from "@/components/Header";
import Sidebar from "@/components/Sidebar";
import { Toaster } from "@/components/ui/sonner";
import "@/styles/globals.css";
import type { AppProps } from "next/app";
import { UserProvider, useUser } from "../lib/AuthContext";
import axiosInstance from "../lib/axiosinstance";

type Theme = "light" | "dark";
type ThemePreference = "auto" | "light" | "dark";

function AppContent({ Component, pageProps }: AppProps) {
  const { user } = useUser();

  const [theme, setTheme] = useState<Theme>("dark");
  const [themePreference, setThemePreference] =
    useState<ThemePreference>("auto");
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  // Load saved theme preference
  useEffect(() => {
    const savedPreference = localStorage.getItem(
      "yourtube_theme_preference"
    );

    if (
      savedPreference === "auto" ||
      savedPreference === "light" ||
      savedPreference === "dark"
    ) {
      setThemePreference(savedPreference);
    }
  }, []);

  // Fetch user's saved theme preference
  useEffect(() => {
    if (!user) {
      setThemePreference("auto");
      localStorage.setItem("yourtube_theme_preference", "auto");
      return;
    }

    let cancelled = false;

    const fetchTheme = async () => {
      try {
        const response = await axiosInstance.get("/user/theme");
        const preference = response.data?.themePreference;

        if (
          !cancelled &&
          ["auto", "light", "dark"].includes(preference)
        ) {
          setThemePreference(preference);
          localStorage.setItem(
            "yourtube_theme_preference",
            preference
          );
        }
      } catch (error) {
        console.error("Unable to load theme preference:", error);
      }
    };

    fetchTheme();

    return () => {
      cancelled = true;
    };
  }, [user]);

  // Automatically select light or dark theme
  useEffect(() => {
    const updateTheme = () => {
      if (themePreference === "light" || themePreference === "dark") {
        setTheme(themePreference);
        return;
      }

      const hour = Number(
        new Intl.DateTimeFormat("en-IN", {
          timeZone: "Asia/Kolkata",
          hour: "2-digit",
          hourCycle: "h23",
        }).format(new Date())
      );

      setTheme(hour >= 5 && hour < 12 ? "light" : "dark");
    };

    updateTheme();

    const interval = setInterval(updateTheme, 60000);

    return () => clearInterval(interval);
  }, [themePreference]);

  // Apply theme to the HTML document
  useEffect(() => {
    document.documentElement.classList.toggle(
      "dark",
      theme === "dark"
    );

    document.documentElement.style.colorScheme = theme;
  }, [theme]);

  return (
    <div style={{ minHeight: "100vh" }}>
      <title>Your-Tube Clone</title>

      <Header
        onMenuClick={() => setIsMobileSidebarOpen((prev) => !prev)}
        themePreference={themePreference}
        onThemePreferenceChange={setThemePreference}
      />

      <Toaster />

      <div className="flex min-h-screen bg-background text-foreground">
        <Sidebar
          isMobileOpen={isMobileSidebarOpen}
          onClose={() => setIsMobileSidebarOpen(false)}
        />

        <main className="flex-1 min-w-0 bg-background text-foreground">
          <Component {...pageProps} />
        </main>
      </div>
    </div>
  );
}

export default function App(props: AppProps) {
  return (
    <UserProvider>
      <AppContent {...props} />
    </UserProvider>
  );
}
