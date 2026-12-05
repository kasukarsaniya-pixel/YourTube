
import {
  Home,
  Compass,
  PlaySquare,
  Clock,
  ThumbsUp,
  History,
  User,
  CreditCard,
  Download,
  Video,
  ShieldCheck,
  X,
} from "lucide-react";

import Link from "next/link";
import React, { useState } from "react";
import { Button } from "./ui/button";
import Channeldialogue from "./channeldialogue";
import { useUser } from "@/lib/AuthContext";

const Sidebar = ({
  isMobileOpen,
  onClose,
}: {
  isMobileOpen: boolean;
  onClose: () => void;
}) => {
  const { user } = useUser();

  const currentUser = user as {
    _id?: string;
    channelname?: string;
  } | null;

  const [isdialogeopen, setisdialogeopen] = useState(false);

  const closeSidebar = () => {
    onClose();
  };

  return (
    <>
      {/* Mobile backdrop */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 md:hidden"
          onClick={closeSidebar}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`
          fixed inset-y-0 left-0 z-50 w-64
          bg-background text-foreground border-r border-border
          min-h-screen p-2 overflow-y-auto
          transition-transform duration-300
          md:sticky md:top-0 md:translate-x-0 md:shrink-0
          ${isMobileOpen ? "translate-x-0" : "-translate-x-full"}
        `}
      >
        {/* Mobile close button */}
        <div className="flex justify-end md:hidden mb-2">
          <Button
            variant="ghost"
            size="icon"
            onClick={closeSidebar}
            aria-label="Close sidebar"
          >
            <X className="w-5 h-5" />
          </Button>
        </div>

        <nav className="space-y-1">
          {/* Public navigation */}

          <Link href="/" className="block" onClick={closeSidebar}>
            <Button
              variant="ghost"
              className="w-full justify-start text-foreground hover:bg-accent hover:text-accent-foreground"
            >
              <Home className="w-5 h-5 mr-3" />
              Home
            </Button>
          </Link>

          <Link href="/explore" className="block" onClick={closeSidebar}>
            <Button
              variant="ghost"
              className="w-full justify-start text-foreground hover:bg-accent hover:text-accent-foreground"
            >
              <Compass className="w-5 h-5 mr-3" />
              Explore
            </Button>
          </Link>

          <Link href="/call" className="block" onClick={closeSidebar}>
            <Button
              variant="ghost"
              className="w-full justify-start text-foreground hover:bg-accent hover:text-accent-foreground"
            >
              <Video className="w-5 h-5 mr-3" />
              Video Call
            </Button>
          </Link>

          <Link href="/subscription" className="block" onClick={closeSidebar}>
            <Button
              variant="ghost"
              className="w-full justify-start text-foreground hover:bg-accent hover:text-accent-foreground"
            >
              <PlaySquare className="w-5 h-5 mr-3" />
              Subscription Plans
            </Button>
          </Link>

          {/* Login-required navigation */}

          {currentUser && (
            <div className="border-t border-border pt-2 mt-2">
              <Link href="/security" className="block" onClick={closeSidebar}>
                <Button
                  variant="ghost"
                  className="w-full justify-start text-foreground hover:bg-accent hover:text-accent-foreground"
                >
                  <ShieldCheck className="w-5 h-5 mr-3" />
                  Security & Devices
                </Button>
              </Link>

              <Link
                href="/payment-history"
                className="block"
                onClick={closeSidebar}
              >
                <Button
                  variant="ghost"
                  className="w-full justify-start text-foreground hover:bg-accent hover:text-accent-foreground"
                >
                  <CreditCard className="w-5 h-5 mr-3" />
                  Payment History
                </Button>
              </Link>

              <Link href="/downloads" className="block" onClick={closeSidebar}>
                <Button
                  variant="ghost"
                  className="w-full justify-start text-foreground hover:bg-accent hover:text-accent-foreground"
                >
                  <Download className="w-5 h-5 mr-3" />
                  Downloads
                </Button>
              </Link>

              <Link href="/history" className="block" onClick={closeSidebar}>
                <Button
                  variant="ghost"
                  className="w-full justify-start text-foreground hover:bg-accent hover:text-accent-foreground"
                >
                  <History className="w-5 h-5 mr-3" />
                  History
                </Button>
              </Link>

              <Link href="/liked" className="block" onClick={closeSidebar}>
                <Button
                  variant="ghost"
                  className="w-full justify-start text-foreground hover:bg-accent hover:text-accent-foreground"
                >
                  <ThumbsUp className="w-5 h-5 mr-3" />
                  Liked videos
                </Button>
              </Link>

              <Link
                href="/watch-later"
                className="block"
                onClick={closeSidebar}
              >
                <Button
                  variant="ghost"
                  className="w-full justify-start text-foreground hover:bg-accent hover:text-accent-foreground"
                >
                  <Clock className="w-5 h-5 mr-3" />
                  Watch later
                </Button>
              </Link>

              {currentUser.channelname ? (
                <Link
                  href={`/channel/${currentUser._id}`}
                  className="block"
                  onClick={closeSidebar}
                >
                  <Button
                    variant="ghost"
                    className="w-full justify-start text-foreground hover:bg-accent hover:text-accent-foreground"
                  >
                    <User className="w-5 h-5 mr-3" />
                    Your channel
                  </Button>
                </Link>
              ) : (
                <div className="px-2 py-1.5">
                  <Button
                    variant="secondary"
                    size="sm"
                    className="w-full"
                    onClick={() => {
                      closeSidebar();
                      setisdialogeopen(true);
                    }}
                  >
                    Create Channel
                  </Button>
                </div>
              )}
            </div>
          )}
        </nav>

        <Channeldialogue
          isopen={isdialogeopen}
          onclose={() => setisdialogeopen(false)}
          mode="create"
        />
      </aside>
    </>
  );
};

export default Sidebar;
