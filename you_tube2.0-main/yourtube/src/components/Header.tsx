
import {
  Bell,
  Menu,
  Mic,
  Search,
  User,
  VideoIcon,
  Sun,
  Moon,
  Monitor,
} from "lucide-react";
import React, { useState } from "react";
import { Button } from "./ui/button";
import Link from "next/link";
import { Input } from "./ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import { Avatar, AvatarFallback, AvatarImage } from "./ui/avatar";
import Channeldialogue from "./channeldialogue";
import { useRouter } from "next/router";
import { useUser } from "@/lib/AuthContext";
import axiosInstance from "@/lib/axiosinstance";

type ThemePreference = "auto" | "light" | "dark";

const Header = ({
  onMenuClick,
  themePreference,
  onThemePreferenceChange,
}: {
  onMenuClick: () => void;
  themePreference: ThemePreference;
  onThemePreferenceChange: (theme: ThemePreference) => void;
}) => {
  const { user, logout, handlegooglesignin } = useUser();
  const [searchQuery, setSearchQuery] = useState("");
  const [isdialogeopen, setisdialogeopen] = useState(false);
  const router = useRouter();

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();

    if (searchQuery.trim()) {
      router.push(`/search?q=${encodeURIComponent(searchQuery.trim())}`);
    }
  };

  const handleThemeChange = async (newTheme: ThemePreference) => {
    try {
      await axiosInstance.put("/user/theme", {
        themePreference: newTheme,
      });

      localStorage.setItem("yourtube_theme_preference", newTheme);
      onThemePreferenceChange(newTheme);
    } catch (error) {
      console.error("Unable to update theme preference:", error);
    }
  };

  return (
    <header className="w-full max-w-full bg-background text-foreground border-b border-border">
      <div className="flex items-center justify-between gap-2 px-2 sm:px-4 py-2">
        {/* Left section */}
        <div className="flex items-center gap-2 shrink-0">
          <Button
            variant="ghost"
            size="icon"
            onClick={onMenuClick}
            aria-label="Toggle sidebar"
          >
            <Menu className="w-6 h-6" />
          </Button>

          <Link href="/" className="flex items-center gap-1">
            <div className="bg-red-600 p-1 rounded shrink-0">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="white">
                <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
              </svg>
            </div>

            <span className="text-lg sm:text-xl font-medium whitespace-nowrap">
              YourTube
            </span>

            <span className="hidden sm:inline text-xs text-muted-foreground ml-1">
              IN
            </span>
          </Link>
        </div>

        {/* Desktop search */}
        <form
          onSubmit={handleSearch}
          className="hidden sm:flex items-center gap-2 flex-1 max-w-2xl mx-4 min-w-0"
        >
          <div className="flex flex-1 min-w-0">
            <Input
              type="search"
              placeholder="Search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="min-w-0 rounded-l-full border-r-0 bg-background text-foreground"
            />

            <Button
              type="submit"
              variant="outline"
              className="rounded-r-full px-6 border border-l-0 bg-muted"
            >
              <Search className="w-5 h-5" />
            </Button>
          </div>

          <Button variant="ghost" size="icon" className="rounded-full">
            <Mic className="w-5 h-5" />
          </Button>
        </form>

        {/* Right section */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          {user ? (
            <>
              <Button
                type="button"
                variant="ghost"
                className="rounded-full flex items-center gap-2 px-2 sm:px-3"
                onClick={() => router.push("/upload")}
              >
                <VideoIcon className="w-5 h-5" />
                <span className="hidden sm:inline font-medium">Create</span>
              </Button>

              <Button
                variant="ghost"
                size="icon"
                className="hidden sm:inline-flex"
              >
                <Bell className="w-6 h-6" />
              </Button>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    className="relative h-8 w-8 rounded-full shrink-0"
                  >
                    <Avatar className="h-8 w-8">
                      <AvatarImage src={user.image} />
                      <AvatarFallback>
                        {user.name?.[0] || "U"}
                      </AvatarFallback>
                    </Avatar>
                  </Button>
                </DropdownMenuTrigger>

                <DropdownMenuContent
                  className="w-72 bg-popover text-popover-foreground"
                  align="end"
                  forceMount
                >
                  {/* Logged-in account details */}
                  <div className="flex items-center gap-3 px-3 py-3">
                    <Avatar className="h-11 w-11 shrink-0">
                      <AvatarImage src={user.image} />
                      <AvatarFallback>
                        {user.name?.[0] || "U"}
                      </AvatarFallback>
                    </Avatar>

                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-sm truncate">
                        {user.name || "YourTube User"}
                      </p>

                      <p className="text-xs text-muted-foreground break-all">
                        {user.email || "Email unavailable"}
                      </p>
                    </div>
                  </div>

                  <DropdownMenuSeparator />

                  {user?.channelname ? (
                    <DropdownMenuItem asChild>
                      <Link href={`/channel/${user?._id}`}>
                        Your channel
                      </Link>
                    </DropdownMenuItem>
                  ) : (
                    <div className="px-2 py-1.5">
                      <Button
                        variant="secondary"
                        size="sm"
                        className="w-full"
                        onClick={() => setisdialogeopen(true)}
                      >
                        Create Channel
                      </Button>
                    </div>
                  )}

                  <DropdownMenuItem asChild>
                    <Link href="/history">History</Link>
                  </DropdownMenuItem>

                  <DropdownMenuItem asChild>
                    <Link href="/liked">Liked videos</Link>
                  </DropdownMenuItem>

                  <DropdownMenuItem asChild>
                    <Link href="/watch-later">Watch later</Link>
                  </DropdownMenuItem>

                  <DropdownMenuSeparator />

                  <DropdownMenuItem asChild>
                    <Link href="/subscription">Subscription Plans</Link>
                  </DropdownMenuItem>

                  <DropdownMenuSeparator />

                  <DropdownMenuItem onClick={() => handleThemeChange("auto")}>
                    <Monitor className="mr-2 h-4 w-4" />
                    Auto theme {themePreference === "auto" ? "✓" : ""}
                  </DropdownMenuItem>

                  <DropdownMenuItem onClick={() => handleThemeChange("light")}>
                    <Sun className="mr-2 h-4 w-4" />
                    Light theme {themePreference === "light" ? "✓" : ""}
                  </DropdownMenuItem>

                  <DropdownMenuItem onClick={() => handleThemeChange("dark")}>
                    <Moon className="mr-2 h-4 w-4" />
                    Dark theme {themePreference === "dark" ? "✓" : ""}
                  </DropdownMenuItem>

                  <DropdownMenuSeparator />

                  <DropdownMenuItem onClick={logout}>
                    Sign out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          ) : (
            <Button
              className="flex items-center gap-2"
              onClick={handlegooglesignin}
            >
              <User className="w-4 h-4" />
              <span className="hidden sm:inline">Sign in</span>
            </Button>
          )}
        </div>
      </div>

      {/* Mobile search */}
      <form
        onSubmit={handleSearch}
        className="flex sm:hidden items-center gap-2 px-3 pb-3 w-full"
      >
        <Input
          type="search"
          placeholder="Search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="flex-1 min-w-0 rounded-l-full bg-background"
        />

        <Button type="submit" variant="outline" size="icon" className="shrink-0">
          <Search className="w-5 h-5" />
        </Button>
      </form>

      <Channeldialogue
        isopen={isdialogeopen}
        onclose={() => setisdialogeopen(false)}
        mode="create"
      />
    </header>
  );
};

export default Header;
