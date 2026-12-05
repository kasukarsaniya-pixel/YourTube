
"use client";

import React, { useEffect, useState } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "./ui/avatar";
import { Textarea } from "./ui/textarea";
import { Button } from "./ui/button";
import MentionTextarea from "./MentionTextarea";
import { Turnstile } from "@marsidev/react-turnstile";
import { formatDistanceToNow, format } from "date-fns";
import { useUser } from "@/lib/AuthContext";
import axiosInstance from "@/lib/axiosinstance";

type LanguageCode = "en" | "hi" | "mr";

interface CommentUser {
  _id: string;
  name?: string;
  channelname?: string;
  image?: string;
  location?: {
    city?: string;
    state?: string;
    country?: string;
  };
}

interface Comment {
  _id: string;
  videoid: string;
  userid: string | CommentUser;
  commentbody: string;
  sourceLanguage?: LanguageCode | null;
  usercommented: string;
  commentedon: string;
  createdAt?: string;
  isEdited?: boolean;
  editedAt?: string;
  likes?: string[];
  dislikes?: string[];
  parentComment?: string | { _id: string } | null;
  mentions?: CommentUser[];
}

interface CommentHistoryEntry {
  _id: string;
  previousText: string;
  newText: string;
  editedAt: string;
  editedBy?: {
    _id: string;
    name?: string;
    channelname?: string;
    image?: string;
  };
}

interface CommentsProps {
  videoId: string;
}

const DELETED_COMMENT_TEXT = "This comment was deleted.";

const languageNames: Record<LanguageCode, string> = {
  en: "English",
  hi: "Hindi",
  mr: "Marathi",
};

const isLanguageCode = (value: unknown): value is LanguageCode =>
  value === "en" || value === "hi" || value === "mr";

// Highlight selected @mentions in blue.
const renderCommentWithMentions = (
  text: string,
  mentions: CommentUser[] = []
) => {
  const usernames = mentions
    .map((user) => user.channelname || user.name)
    .filter((name): name is string => Boolean(name));

  if (!usernames.length) return text;

  const escapeRegex = (value: string) =>
    value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  const sortedUsernames = [...new Set(usernames)].sort(
    (a, b) => b.length - a.length
  );

  const pattern = new RegExp(
    `(@(?:${sortedUsernames.map(escapeRegex).join("|")}))`,
    "gi"
  );

  return text.split(pattern).map((part, index) => {
    const isMention = sortedUsernames.some(
      (name) => part.toLowerCase() === `@${name}`.toLowerCase()
    );

    return isMention ? (
      <span key={index} className="font-semibold text-blue-600">
        {part}
      </span>
    ) : (
      part
    );
  });
};

const Comments = ({ videoId }: CommentsProps) => {
  const [comments, setComments] = useState<Comment[]>([]);
  const [newComment, setNewComment] = useState("");
  const [newCommentMentions, setNewCommentMentions] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");

  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const [replyMentions, setReplyMentions] = useState<string[]>([]);

  const [sort, setSort] = useState("newest");
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  // Preferred language
  const [targetLanguage, setTargetLanguage] = useState<LanguageCode>("en");
  const [languageLoading, setLanguageLoading] = useState(false);
  const [languageSaving, setLanguageSaving] = useState(false);

  // Translation state
  const [translations, setTranslations] = useState<Record<string, string>>({});
  const [translatingIds, setTranslatingIds] = useState<string[]>([]);
  const [translationErrors, setTranslationErrors] = useState<
    Record<string, string>
  >({});

  // Edit history
  const [openHistoryId, setOpenHistoryId] = useState<string | null>(null);
  const [commentHistories, setCommentHistories] = useState<
    Record<string, CommentHistoryEntry[]>
  >({});
  const [historyLoadingIds, setHistoryLoadingIds] = useState<string[]>([]);
  const [historyErrors, setHistoryErrors] = useState<Record<string, string>>(
    {}
  );

  // CAPTCHA
  const [captchaRequired, setCaptchaRequired] = useState(false);
  const [captchaToken, setCaptchaToken] = useState("");

  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || "";

  const { user } = useUser();
  const currentUserId = user?._id;

  // Load saved preferred language
  useEffect(() => {
    if (!currentUserId) {
      setTargetLanguage("en");
      setLanguageLoading(false);
      return;
    }

    let cancelled = false;

    const loadPreferredLanguage = async () => {
      setLanguageLoading(true);

      try {
        const response = await axiosInstance.get(
          "/user/preferred-language"
        );

        const savedLanguage = response.data.preferredLanguage;

        if (!cancelled && isLanguageCode(savedLanguage)) {
          setTargetLanguage(savedLanguage);
        }
      } catch (error) {
        console.error("Unable to load preferred language:", error);

        if (!cancelled) {
          setMessage("Unable to load your preferred language.");
        }
      } finally {
        if (!cancelled) {
          setLanguageLoading(false);
        }
      }
    };

    loadPreferredLanguage();

    return () => {
      cancelled = true;
    };
  }, [currentUserId]);

  // Save preferred language
  const handlePreferredLanguageChange = async (
    language: LanguageCode
  ) => {
    const previousLanguage = targetLanguage;

    setTargetLanguage(language);
    setLanguageSaving(true);
    setMessage("");

    setTranslations({});
    setTranslationErrors({});
    setTranslatingIds([]);

    try {
      const response = await axiosInstance.put(
        "/user/preferred-language",
        { preferredLanguage: language }
      );

      const savedLanguage = response.data.preferredLanguage;

      if (!isLanguageCode(savedLanguage)) {
        throw new Error("The server returned an unsupported language.");
      }

      setTargetLanguage(savedLanguage);

      setMessage(
        `Preferred language saved: ${languageNames[savedLanguage]}.`
      );
    } catch (error: any) {
      setTargetLanguage(previousLanguage);

      setTranslations({});
      setTranslationErrors({});
      setTranslatingIds([]);

      setMessage(
        error.response?.data?.message ||
          error.message ||
          "Unable to save your preferred language."
      );
    } finally {
      setLanguageSaving(false);
    }
  };

  // Load comments
  const loadComments = async () => {
    try {
      const response = await axiosInstance.get(
        `/comment/${videoId}?sort=${sort}`
      );

      setComments(response.data);
    } catch (error) {
      console.error("Error loading comments:", error);
      setMessage("Unable to load comments.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setLoading(true);
    loadComments();
  }, [videoId, sort]);

  // Automatically translate comments into the preferred language.
  useEffect(() => {
    if (languageLoading || languageSaving || loading) return;

    let cancelled = false;
    let activeIds: string[] = [];

    const translateAutomatically = async () => {
      const commentsToTranslate = comments.filter((item) => {
        const sourceLanguage = item.sourceLanguage;

        return (
          item.commentbody !== DELETED_COMMENT_TEXT &&
          isLanguageCode(sourceLanguage) &&
          sourceLanguage !== targetLanguage &&
          !translations[item._id] &&
          !translationErrors[item._id] &&
          !translatingIds.includes(item._id)
        );
      });

      if (commentsToTranslate.length === 0) return;

      activeIds = commentsToTranslate.map((item) => item._id);

      setTranslatingIds((previous) => [
        ...new Set([...previous, ...activeIds]),
      ]);

      await Promise.all(
        commentsToTranslate.map(async (item) => {
          try {
            const response = await axiosInstance.post(
              "/comment/translate",
              {
                text: item.commentbody,
                sourceLanguage: item.sourceLanguage,
                targetLanguage,
              }
            );

            const translatedText =
              response.data?.translatedText?.trim();

            if (!translatedText) {
              throw new Error(
                "Translation service returned an empty translation."
              );
            }

            if (!cancelled) {
              setTranslations((previous) => ({
                ...previous,
                [item._id]: translatedText,
              }));

              setTranslationErrors((previous) => {
                const updated = { ...previous };
                delete updated[item._id];
                return updated;
              });
            }
          } catch (error: any) {
            console.error(
              `Translation failed for comment ${item._id}:`,
              error.response?.data || error.message || error
            );

            if (!cancelled) {
              setTranslationErrors((previous) => ({
                ...previous,
                [item._id]:
                  error.response?.data?.message ||
                  error.message ||
                  "Translation failed. You can try again.",
              }));
            }
          } finally {
            if (!cancelled) {
              setTranslatingIds((previous) =>
                previous.filter((id) => id !== item._id)
              );
            }
          }
        })
      );
    };

    translateAutomatically();

    return () => {
      cancelled = true;

      if (activeIds.length > 0) {
        setTranslatingIds((previous) =>
          previous.filter((id) => !activeIds.includes(id))
        );
      }
    };

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    comments,
    targetLanguage,
    languageLoading,
    languageSaving,
    loading,
  ]);

  // Manual retry if automatic translation fails
  const handleTranslate = async (item: Comment) => {
    if (item.commentbody === DELETED_COMMENT_TEXT) return;

    const sourceLanguage = item.sourceLanguage;

    if (!sourceLanguage || !isLanguageCode(sourceLanguage)) {
      setTranslationErrors((previous) => ({
        ...previous,
        [item._id]: "Original language could not be detected.",
      }));
      return;
    }

    if (sourceLanguage === targetLanguage) {
      setTranslations((previous) => {
        const updated = { ...previous };
        delete updated[item._id];
        return updated;
      });
      return;
    }

    setTranslatingIds((previous) =>
      previous.includes(item._id) ? previous : [...previous, item._id]
    );

    setTranslationErrors((previous) => ({
      ...previous,
      [item._id]: "",
    }));

    try {
      const response = await axiosInstance.post("/comment/translate", {
        text: item.commentbody,
        sourceLanguage,
        targetLanguage,
      });

      const translatedText = response.data?.translatedText?.trim();

      if (!translatedText) {
        throw new Error("Translation service returned an empty translation.");
      }

      setTranslations((previous) => ({
        ...previous,
        [item._id]: translatedText,
      }));

      setTranslationErrors((previous) => {
        const updated = { ...previous };
        delete updated[item._id];
        return updated;
      });
    } catch (error: any) {
      setTranslationErrors((previous) => ({
        ...previous,
        [item._id]:
          error.response?.data?.message ||
          error.message ||
          "Translation failed. Please try again.",
      }));
    } finally {
      setTranslatingIds((previous) =>
        previous.filter((id) => id !== item._id)
      );
    }
  };

  // Load comment edit history
  const handleViewHistory = async (commentId: string) => {
    if (openHistoryId === commentId) {
      setOpenHistoryId(null);
      return;
    }

    setOpenHistoryId(commentId);

    if (commentHistories[commentId]) return;

    setHistoryLoadingIds((previous) =>
      previous.includes(commentId)
        ? previous
        : [...previous, commentId]
    );

    setHistoryErrors((previous) => ({
      ...previous,
      [commentId]: "",
    }));

    try {
      const response = await axiosInstance.get(
        `/comment/history/${commentId}`
      );

      setCommentHistories((previous) => ({
        ...previous,
        [commentId]: response.data.history || [],
      }));
    } catch (error: any) {
      setHistoryErrors((previous) => ({
        ...previous,
        [commentId]:
          error.response?.data?.message ||
          "Unable to load comment history.",
      }));
    } finally {
      setHistoryLoadingIds((previous) =>
        previous.filter((id) => id !== commentId)
      );
    }
  };

  // Handle CAPTCHA responses
  const handleCaptchaResponse = (error: any) => {
    const response = error.response;

    if (response?.status === 428 && response.data?.captchaRequired) {
      setCaptchaRequired(true);
      setCaptchaToken("");
      setMessage(
        response.data.message || "Please complete CAPTCHA to continue."
      );
      return true;
    }

    if (response?.data?.captchaRequired) {
      setCaptchaRequired(true);
      setCaptchaToken("");
      setMessage(
        response.data.message || "CAPTCHA verification failed. Try again."
      );
      return true;
    }

    return false;
  };

  // Submit a new comment
  const handleSubmitComment = async () => {
    if (!currentUserId || !newComment.trim()) return;

    if (captchaRequired && !captchaToken) {
      setMessage("Please complete the CAPTCHA first.");
      return;
    }

    setIsSubmitting(true);
    setMessage("");

    const tokenBeingUsed = captchaToken;

    try {
      const response = await axiosInstance.post(
        "/comment/postcomment",
        {
          videoid: videoId,
          commentbody: newComment.trim(),
          mentions: newCommentMentions,
          ...(tokenBeingUsed ? { captchaToken: tokenBeingUsed } : {}),
        }
      );

      if (response.data.result) {
        setNewComment("");
        setNewCommentMentions([]);
        setCaptchaRequired(false);
        setCaptchaToken("");
        setMessage("");
        await loadComments();
      }
    } catch (error: any) {
      console.error(
        "Comment submission error:",
        error.response?.data || error
      );

      const captchaHandled = handleCaptchaResponse(error);

      if (!captchaHandled) {
        setMessage(
          error.response?.data?.message || "Unable to post comment."
        );

        if (tokenBeingUsed) {
          setCaptchaToken("");

          if (error.response?.status === 409) {
            setCaptchaRequired(false);
          } else {
            setCaptchaRequired(true);
          }
        }
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  // Submit a reply
  const handleReply = async (parentId: string) => {
    if (!replyText.trim()) return;

    if (captchaRequired && !captchaToken) {
      setMessage("Please complete the CAPTCHA first.");
      return;
    }

    const tokenBeingUsed = captchaToken;

    try {
      await axiosInstance.post("/comment/postcomment", {
        videoid: videoId,
        commentbody: replyText.trim(),
        parentComment: parentId,
        mentions: replyMentions,
        ...(tokenBeingUsed ? { captchaToken: tokenBeingUsed } : {}),
      });

      setReplyText("");
      setReplyMentions([]);
      setReplyingTo(null);
      setCaptchaRequired(false);
      setCaptchaToken("");
      setMessage("");
      await loadComments();
    } catch (error: any) {
      console.error(
        "Reply submission error:",
        error.response?.data || error
      );

      const captchaHandled = handleCaptchaResponse(error);

      if (!captchaHandled) {
        setMessage(
          error.response?.data?.message || "Unable to post reply."
        );

        if (tokenBeingUsed) {
          setCaptchaRequired(true);
          setCaptchaToken("");
        }
      }
    }
  };

  // Like or dislike
  const handleReaction = async (
    id: string,
    reaction: "like" | "dislike"
  ) => {
    try {
      await axiosInstance.post(`/comment/react/${id}`, { reaction });
      await loadComments();
    } catch (error: any) {
      setMessage(
        error.response?.data?.message || "Unable to update reaction."
      );
    }
  };

  // Report a comment
  const handleReport = async (id: string) => {
    const reason = window.prompt(
      "Enter report reason: Spam, Harassment, Offensive content, or Other"
    );

    if (!reason) return;

    const reasons: Record<string, string> = {
      spam: "Spam",
      harassment: "Harassment",
      "offensive content": "Offensive content",
      other: "Other",
    };

    const selectedReason = reasons[reason.trim().toLowerCase()];

    if (!selectedReason) {
      setMessage("Please enter one of the listed report reasons.");
      return;
    }

    try {
      const response = await axiosInstance.post(
        `/comment/report/${id}`,
        { reason: selectedReason }
      );

      setMessage(response.data.message || "Comment reported.");
      await loadComments();
    } catch (error: any) {
      setMessage(
        error.response?.data?.message || "Unable to report comment."
      );
    }
  };

  // Start editing
  const handleEdit = (item: Comment) => {
    if (item.commentbody === DELETED_COMMENT_TEXT) return;

    setEditingCommentId(item._id);
    setEditText(item.commentbody);
  };

  // Save edited comment
  const handleUpdateComment = async () => {
    if (!editingCommentId || !editText.trim()) return;

    const updatedCommentId = editingCommentId;

    try {
      await axiosInstance.post(
        `/comment/editcomment/${updatedCommentId}`,
        { commentbody: editText.trim() }
      );

      setEditingCommentId(null);
      setEditText("");

      setCommentHistories((previous) => {
        const updated = { ...previous };
        delete updated[updatedCommentId];
        return updated;
      });

      setTranslations((previous) => {
        const updated = { ...previous };
        delete updated[updatedCommentId];
        return updated;
      });

      setTranslationErrors((previous) => {
        const updated = { ...previous };
        delete updated[updatedCommentId];
        return updated;
      });

      await loadComments();
      setMessage("Comment updated successfully.");
    } catch (error: any) {
      setMessage(
        error.response?.data?.message || "Unable to update comment."
      );
    }
  };

  // Delete own comment
  const handleDelete = async (id: string) => {
    if (!window.confirm("Are you sure you want to delete this comment?")) {
      return;
    }

    try {
      await axiosInstance.delete(`/comment/deletecomment/${id}`);

      setTranslations((previous) => {
        const updated = { ...previous };
        delete updated[id];
        return updated;
      });

      await loadComments();
      setMessage("Comment deleted.");
    } catch (error: any) {
      setMessage(
        error.response?.data?.message || "Unable to delete comment."
      );
    }
  };

  // Show original comment
  const handleShowOriginal = (id: string) => {
    setTranslations((previous) => {
      const updated = { ...previous };
      delete updated[id];
      return updated;
    });
  };

  const topLevelComments = comments.filter(
    (item) => !item.parentComment
  );

  const getReplies = (id: string) =>
    comments.filter((item) => {
      const parentId =
        typeof item.parentComment === "string"
          ? item.parentComment
          : item.parentComment?._id;

      return parentId === id;
    });

  // Render one comment or reply
  const renderComment = (item: Comment, isReply = false) => {
    const ownerId =
      typeof item.userid === "string"
        ? item.userid
        : item.userid?._id;

    const isOwner = currentUserId === ownerId;
    const isDeleted = item.commentbody === DELETED_COMMENT_TEXT;

    const likeIds = item.likes || [];
    const dislikeIds = item.dislikes || [];

    const isTranslating = translatingIds.includes(item._id);
    const translatedText = translations[item._id];
    const translationError = translationErrors[item._id];

    const sourceLanguage =
      item.sourceLanguage && isLanguageCode(item.sourceLanguage)
        ? item.sourceLanguage
        : null;

    const profile =
      typeof item.userid === "object"
        ? item.userid
        : undefined;

    const locationText = [
      profile?.location?.city,
      profile?.location?.state,
      profile?.location?.country,
    ]
      .filter(Boolean)
      .join(", ");

    const isHistoryOpen = openHistoryId === item._id;
    const isHistoryLoading = historyLoadingIds.includes(item._id);
    const history = commentHistories[item._id] || [];
    const historyError = historyErrors[item._id];

    return (
      <div
        key={item._id}
        className={`flex gap-3 ${isReply ? "ml-8 mt-4" : "mt-5"}`}
      >
        <Avatar className="w-10 h-10 shrink-0">
          <AvatarImage src={profile?.image || ""} />
          <AvatarFallback className="bg-muted text-muted-foreground">
            {item.usercommented?.[0] || "U"}
          </AvatarFallback>
        </Avatar>

        <div className="flex-1 min-w-0 text-foreground">
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <span className="font-medium text-sm text-foreground">
              {item.usercommented ||
                profile?.channelname ||
                profile?.name ||
                "User"}
            </span>

            {locationText && (
              <span className="text-xs text-muted-foreground">
                {locationText}
              </span>
            )}

            <span className="text-xs text-muted-foreground">
              {formatDistanceToNow(
                new Date(item.createdAt || item.commentedon)
              )}{" "}
              ago
            </span>

            {item.isEdited && !isDeleted && (
              <span className="text-xs text-muted-foreground">
                (edited)
              </span>
            )}
          </div>

          {editingCommentId === item._id && !isDeleted ? (
            <div className="space-y-2">
              <Textarea
                value={editText}
                onChange={(event) => setEditText(event.target.value)}
                maxLength={2000}
                className="bg-background text-foreground"
              />

              <div className="flex gap-2">
                <Button
                  onClick={handleUpdateComment}
                  disabled={!editText.trim()}
                >
                  Save
                </Button>

                <Button
                  variant="ghost"
                  onClick={() => {
                    setEditingCommentId(null);
                    setEditText("");
                  }}
                >
                  Cancel
                </Button>
              </div>
            </div>
          ) : (
            <>
              <p
                className={`text-sm whitespace-pre-wrap break-words ${
                  isDeleted
                    ? "text-muted-foreground italic"
                    : "text-foreground"
                }`}
              >
                {isDeleted
                  ? DELETED_COMMENT_TEXT
                  : translatedText
                  ? translatedText
                  : renderCommentWithMentions(
                      item.commentbody,
                      item.mentions || []
                    )}
              </p>

              {!isDeleted && (
                <>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <span className="text-xs text-muted-foreground">
                      Original:{" "}
                      {sourceLanguage
                        ? languageNames[sourceLanguage]
                        : "Language not detected"}
                    </span>

                    {isTranslating && (
                      <span className="text-xs text-muted-foreground">
                        Translating into {languageNames[targetLanguage]}...
                      </span>
                    )}

                    {translatedText && (
                      <>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleShowOriginal(item._id)}
                        >
                          Show original
                        </Button>

                        <span className="text-xs text-muted-foreground">
                          Translated into {languageNames[targetLanguage]}
                        </span>
                      </>
                    )}

                    {translationError && sourceLanguage && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleTranslate(item)}
                        disabled={isTranslating}
                      >
                        Retry translation
                      </Button>
                    )}
                  </div>

                  {translationError && (
                    <p className="text-xs text-red-500 mt-1" role="alert">
                      {translationError}
                    </p>
                  )}
                </>
              )}

              <div className="flex gap-3 mt-2 flex-wrap text-sm text-muted-foreground">
                {!isDeleted && (
                  <>
                    <button
                      type="button"
                      className="hover:text-foreground transition-colors"
                      onClick={() => handleReaction(item._id, "like")}
                    >
                      👍 {likeIds.length}
                    </button>

                    <button
                      type="button"
                      className="hover:text-foreground transition-colors"
                      onClick={() => handleReaction(item._id, "dislike")}
                    >
                      👎 {dislikeIds.length}
                    </button>

                    {!isReply && (
                      <button
                        type="button"
                        className="hover:text-foreground transition-colors"
                        onClick={() => {
                          setReplyingTo(
                            replyingTo === item._id ? null : item._id
                          );
                          setReplyText("");
                          setReplyMentions([]);
                        }}
                      >
                        Reply
                      </button>
                    )}

                    {isOwner && (
                      <>
                        <button
                          type="button"
                          className="hover:text-foreground transition-colors"
                          onClick={() => handleEdit(item)}
                        >
                          Edit
                        </button>

                        <button
                          type="button"
                          className="hover:text-foreground transition-colors"
                          onClick={() => handleDelete(item._id)}
                        >
                          Delete
                        </button>

                        <button
                          type="button"
                          className="hover:text-foreground transition-colors"
                          onClick={() => handleViewHistory(item._id)}
                        >
                          {isHistoryOpen
                            ? "Hide edit history"
                            : "View edit history"}
                        </button>
                      </>
                    )}

                    {!isOwner && user && (
                      <button
                        type="button"
                        className="hover:text-foreground transition-colors"
                        onClick={() => handleReport(item._id)}
                      >
                        Report
                      </button>
                    )}
                  </>
                )}
              </div>

              {isOwner && isHistoryOpen && !isDeleted && (
                <div className="mt-3 rounded-md border border-border bg-card text-card-foreground p-3 space-y-3">
                  <h4 className="font-medium text-sm">
                    Comment edit history
                  </h4>

                  {isHistoryLoading && (
                    <p className="text-sm text-muted-foreground">
                      Loading edit history...
                    </p>
                  )}

                  {historyError && (
                    <p className="text-sm text-red-500" role="alert">
                      {historyError}
                    </p>
                  )}

                  {!isHistoryLoading &&
                    !historyError &&
                    history.length === 0 && (
                      <p className="text-sm text-muted-foreground">
                        No previous edits found for this comment.
                      </p>
                    )}

                  {history.map((entry) => (
                    <div
                      key={entry._id}
                      className="border-t border-border pt-3 space-y-2"
                    >
                      <p className="text-xs text-muted-foreground">
                        Edited{" "}
                        {entry.editedAt
                          ? format(
                              new Date(entry.editedAt),
                              "dd MMM yyyy, hh:mm a"
                            )
                          : "at an unknown time"}
                      </p>

                      <div>
                        <p className="text-xs font-semibold text-muted-foreground mb-1">
                          Previous version
                        </p>
                        <p className="text-sm whitespace-pre-wrap break-words text-foreground">
                          {entry.previousText}
                        </p>
                      </div>

                      <div>
                        <p className="text-xs font-semibold text-muted-foreground mb-1">
                          Updated version
                        </p>
                        <p className="text-sm whitespace-pre-wrap break-words text-foreground">
                          {entry.newText}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {!isDeleted && replyingTo === item._id && (
                <div className="mt-3 space-y-2">
                  <MentionTextarea
                    placeholder="Write a reply..."
                    value={replyText}
                    onChange={setReplyText}
                    onMentionsChange={setReplyMentions}
                    maxLength={2000}
                    className="bg-background text-foreground placeholder:text-muted-foreground"
                  />

                  <div className="flex gap-2">
                    <Button
                      onClick={() => handleReply(item._id)}
                      disabled={!replyText.trim()}
                    >
                      Reply
                    </Button>

                    <Button
                      variant="ghost"
                      onClick={() => {
                        setReplyingTo(null);
                        setReplyText("");
                        setReplyMentions([]);
                      }}
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}

          {!isReply &&
            getReplies(item._id).map((reply) =>
              renderComment(reply, true)
            )}
        </div>
      </div>
    );
  };

  if (loading) {
    return (
      <div className="text-foreground">
        Loading comments...
      </div>
    );
  }

  return (
    <div className="space-y-5 text-foreground">
      <h2 className="text-xl font-semibold text-foreground">
        {comments.length} Comments
      </h2>

      {/* Preferred language */}
      {user && (
        <div className="flex flex-wrap items-center gap-3 rounded-md border border-border bg-card p-3">
          <label
            htmlFor="preferred-comment-language"
            className="text-sm font-medium text-foreground"
          >
            My preferred language:
          </label>

          <select
            id="preferred-comment-language"
            value={targetLanguage}
            disabled={languageLoading || languageSaving}
            onChange={(event) => {
              const value = event.target.value;

              if (isLanguageCode(value)) {
                handlePreferredLanguageChange(value);
              }
            }}
            className="border border-input rounded-md p-2 text-sm bg-background text-foreground disabled:opacity-60"
          >
            {Object.entries(languageNames).map(([code, name]) => (
              <option key={code} value={code}>
                {name}
              </option>
            ))}
          </select>

          <span className="text-xs text-muted-foreground">
            {languageLoading
              ? "Loading preference..."
              : languageSaving
              ? "Saving..."
              : "Your selection is saved to your account."}
          </span>
        </div>
      )}

      {/* Sorting */}
      <div className="flex items-center gap-2">
        <label
          htmlFor="comment-sort"
          className="text-sm text-foreground"
        >
          Sort:
        </label>

        <select
          id="comment-sort"
          value={sort}
          onChange={(event) => setSort(event.target.value)}
          className="border border-input rounded-md p-2 text-sm bg-background text-foreground"
        >
          <option value="newest">Newest</option>
          <option value="oldest">Oldest</option>
          <option value="mostLiked">Most liked</option>
          <option value="relevant">Relevant</option>
        </select>
      </div>

      {message && (
        <p role="status" className="text-sm text-amber-600">
          {message}
        </p>
      )}

      {/* CAPTCHA */}
      {captchaRequired && (
        <div className="rounded-md border border-border bg-card p-4 space-y-2">
          <p className="text-sm font-medium text-foreground">
            Please verify that you are human to continue.
          </p>

          {siteKey ? (
            <Turnstile
              siteKey={siteKey}
              onSuccess={(token) => {
                setCaptchaToken(token);
                setMessage(
                  "CAPTCHA completed. You can retry your comment."
                );
              }}
              onExpire={() => {
                setCaptchaToken("");
                setMessage(
                  "CAPTCHA expired. Please complete it again."
                );
              }}
              onError={() => {
                setCaptchaToken("");
                setMessage(
                  "CAPTCHA could not load. Please refresh and try again."
                );
              }}
            />
          ) : (
            <p className="text-sm text-red-500">
              CAPTCHA site key is missing. Check your frontend .env.local file.
            </p>
          )}

          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              setCaptchaRequired(false);
              setCaptchaToken("");
              setMessage("");
            }}
          >
            Cancel CAPTCHA
          </Button>
        </div>
      )}

      {/* New comment */}
      {user && (
        <div className="flex gap-4">
          <Avatar className="w-10 h-10 shrink-0">
            <AvatarImage src={user.image || ""} />
            <AvatarFallback className="bg-muted text-muted-foreground">
              {user.name?.[0] || "U"}
            </AvatarFallback>
          </Avatar>

          <div className="flex-1 space-y-2">
            <MentionTextarea
              placeholder="Add a comment..."
              value={newComment}
              onChange={setNewComment}
              onMentionsChange={setNewCommentMentions}
              maxLength={2000}
              className="min-h-[80px] resize-none border-0 border-b-2 rounded-none bg-background text-foreground placeholder:text-muted-foreground focus-visible:ring-0"
            />

            <div className="flex gap-2 justify-end">
              <Button
                variant="ghost"
                onClick={() => {
                  setNewComment("");
                  setNewCommentMentions([]);
                }}
                disabled={!newComment.trim()}
              >
                Cancel
              </Button>

              <Button
                onClick={handleSubmitComment}
                disabled={!newComment.trim() || isSubmitting}
              >
                {isSubmitting ? "Posting..." : "Comment"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {topLevelComments.length === 0 ? (
        <p className="text-sm text-muted-foreground italic">
          No comments yet. Be the first to comment!
        </p>
      ) : (
        topLevelComments.map((item) => renderComment(item))
      )}
    </div>
  );
};

export default Comments;
