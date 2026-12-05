
"use client";

import React, { useEffect, useRef, useState } from "react";
import { Textarea } from "./ui/textarea";
import axiosInstance from "@/lib/axiosinstance";

interface MentionUser {
  _id: string;
  name?: string;
  channelname?: string;
  image?: string;
}

interface MentionTextareaProps {
  value: string;
  onChange: (value: string) => void;
  onMentionsChange: (userIds: string[]) => void;
  placeholder: string;
  maxLength?: number;
  className?: string;
}

const MentionTextarea = ({
  value,
  onChange,
  onMentionsChange,
  placeholder,
  maxLength = 2000,
  className,
}: MentionTextareaProps) => {
  const [users, setUsers] = useState<MentionUser[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [cursorPosition, setCursorPosition] = useState(0);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const mentionStart = useRef(-1);
  const selectedMentions = useRef<Map<string, string>>(new Map());

  // Detect the @mention immediately before the cursor.
  useEffect(() => {
    const textBeforeCursor = value.slice(0, cursorPosition);

    const match = textBeforeCursor.match(
      /(?:^|[\s(])@([a-zA-Z0-9_.-]{1,30})$/
    );

    if (!match) {
      setShowSuggestions(false);
      setUsers([]);
      setLoadingUsers(false);
      setActiveIndex(0);
      return;
    }

    const searchText = match[1];

    mentionStart.current =
      cursorPosition - searchText.length - 1;

    setQuery(searchText);
    setShowSuggestions(true);
    setLoadingUsers(true);
    setActiveIndex(0);

    let cancelled = false;

    const timer = setTimeout(async () => {
      try {
        const response = await axiosInstance.get(
          `/user/users/search?q=${encodeURIComponent(searchText)}`
        );

        if (!cancelled) {
          setUsers(response.data.users || []);
          setActiveIndex(0);
        }
      } catch (error) {
        if (!cancelled) {
          setUsers([]);
          console.error("Mention search failed:", error);
        }
      } finally {
        if (!cancelled) {
          setLoadingUsers(false);
        }
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [value, cursorPosition]);

  // Close suggestions when clicking outside.
  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        wrapperRef.current &&
        !wrapperRef.current.contains(event.target as Node)
      ) {
        setShowSuggestions(false);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
    };
  }, []);

  // Remove selected mentions if their text is removed.
  const updateText = (newValue: string) => {
    for (const [userId, username] of selectedMentions.current) {
      if (!newValue.includes(`@${username}`)) {
        selectedMentions.current.delete(userId);
      }
    }

    onMentionsChange(Array.from(selectedMentions.current.keys()));
    onChange(newValue);
  };

  // Insert selected username and remember its user ID.
  const selectUser = (selectedUser: MentionUser) => {
    const username =
      selectedUser.channelname || selectedUser.name || "user";

    const start = mentionStart.current;

    if (start < 0) return;

    const beforeMention = value.slice(0, start);

    const afterMention = value.slice(
      start + query.length + 1
    );

    const updatedValue = `${beforeMention}@${username} ${afterMention}`;

    const newCursorPosition =
      beforeMention.length + username.length + 2;

    selectedMentions.current.set(
      selectedUser._id,
      username
    );

    onMentionsChange(
      Array.from(selectedMentions.current.keys())
    );

    onChange(updatedValue);

    setShowSuggestions(false);
    setUsers([]);
    setLoadingUsers(false);
    setActiveIndex(0);
    setCursorPosition(newCursorPosition);

    requestAnimationFrame(() => {
      const textarea = textareaRef.current;

      if (textarea) {
        textarea.focus();
        textarea.setSelectionRange(
          newCursorPosition,
          newCursorPosition
        );
      }
    });
  };

  // Handle keyboard navigation.
  const handleKeyDown = (
    event: React.KeyboardEvent<HTMLTextAreaElement>
  ) => {
    if (!showSuggestions) return;

    if (event.key === "Escape") {
      event.preventDefault();
      setShowSuggestions(false);
      return;
    }

    if (loadingUsers || users.length === 0) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();

      setActiveIndex((previous) =>
        previous < users.length - 1 ? previous + 1 : 0
      );
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();

      setActiveIndex((previous) =>
        previous > 0 ? previous - 1 : users.length - 1
      );
    }

    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      selectUser(users[activeIndex]);
    }
  };

  return (
    <div ref={wrapperRef} className="relative">
      <Textarea
        ref={textareaRef}
        placeholder={placeholder}
        value={value}
        onChange={(event) => {
          updateText(event.target.value);
          setCursorPosition(event.target.selectionStart);
        }}
        onClick={(event) => {
          setCursorPosition(event.currentTarget.selectionStart);
        }}
        onKeyUp={(event) => {
          if (
            !["ArrowDown", "ArrowUp", "Enter", "Escape"].includes(
              event.key
            )
          ) {
            setCursorPosition(event.currentTarget.selectionStart);
          }
        }}
        maxLength={maxLength}
        className={className}
        onKeyDown={handleKeyDown}
      />

      {showSuggestions && (
        <div className="absolute bottom-full z-50 mb-2 max-h-52 w-full overflow-y-auto rounded-md border border-border bg-background shadow-lg">
          {loadingUsers ? (
            <p className="p-3 text-sm text-muted-foreground">
              Searching users...
            </p>
          ) : users.length > 0 ? (
            users.map((person, index) => (
              <button
                type="button"
                key={person._id}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => selectUser(person)}
                className={`flex w-full items-center gap-3 p-3 text-left ${
                  index === activeIndex
                    ? "bg-muted"
                    : "hover:bg-muted"
                }`}
              >
                {person.image ? (
                  <img
                    src={person.image}
                    alt=""
                    className="h-8 w-8 rounded-full object-cover"
                  />
                ) : (
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-muted">
                    {(person.name || "U")[0]}
                  </div>
                )}

                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {person.channelname || person.name}
                  </p>

                  {person.channelname && person.name && (
                    <p className="truncate text-xs text-muted-foreground">
                      {person.name}
                    </p>
                  )}
                </div>
              </button>
            ))
          ) : (
            <p className="p-3 text-sm text-muted-foreground">
              No users found.
            </p>
          )}
        </div>
      )}
    </div>
  );
};

export default MentionTextarea;
