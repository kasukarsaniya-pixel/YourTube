
import { useRouter } from "next/router";
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from "firebase/auth";

import {
  useState,
  createContext,
  useEffect,
  useContext,
  useCallback,
} from "react";

import type { ReactNode } from "react";

import { provider, auth } from "./firebase";
import axiosInstance from "./axiosinstance";

type UserData = {
  _id?: string;
  email?: string;
  name?: string;
  channelname?: string;
  image?: string;
  [key: string]: any;
};

type UserContextType = {
  user: UserData | null;
  authReady: boolean;
  login: (userdata: UserData) => void;
  logout: () => Promise<void>;
  handlegooglesignin: () => Promise<void>;
  verifyOTP: (otp: string) => Promise<boolean>;
  isOtpRequired: boolean;
  otpMessage: string;
  otpError: string;
};

const UserContext = createContext<UserContextType>({
  user: null,
  authReady: false,
  login: (_userdata: UserData) => {},
  logout: async () => {},
  handlegooglesignin: async () => {},
  verifyOTP: async (_otp: string) => false,
  isOtpRequired: false,
  otpMessage: "",
  otpError: "",
});

const getDeviceId = (): string => {
  let deviceId = localStorage.getItem("yourtube_device_id");

  if (!deviceId) {
    deviceId =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

    localStorage.setItem("yourtube_device_id", deviceId);
  }

  return deviceId;
};

export const UserProvider = ({
  children,
}: {
  children: ReactNode;
}) => {
  const [user, setUser] = useState<UserData | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const router = useRouter();

  const [isOtpRequired, setIsOtpRequired] = useState(false);
  const [otpMessage, setOtpMessage] = useState("");
  const [otpError, setOtpError] = useState("");

  const login = useCallback((userdata: UserData): void => {
    setUser(userdata);
    localStorage.setItem("user", JSON.stringify(userdata));
    setIsOtpRequired(false);
    setOtpMessage("");
    setOtpError("");
  }, []);

  const logout = async (): Promise<void> => {
    setUser(null);
    localStorage.removeItem("user");
    setIsOtpRequired(false);
    setOtpMessage("");
    setOtpError("");

    try {
      await signOut(auth);
    } catch (error: unknown) {
      console.error("Sign out error:", error);
    }
  };

  const handlegooglesignin = async (): Promise<void> => {
    try {
      setOtpError("");
      setOtpMessage("");
      setIsOtpRequired(false);

      await signInWithPopup(auth, provider);
    } catch (error: unknown) {
      console.error("Google sign-in error:", error);
      setOtpError("Google sign-in failed. Please try again.");
    }
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(
      auth,
      async (firebaseuser) => {
        if (!firebaseuser) {
          setUser(null);
          localStorage.removeItem("user");
          setIsOtpRequired(false);
          setOtpMessage("");
          setOtpError("");
          setAuthReady(true);
          return;
        }

        try {
          setOtpError("");

          const idToken = await firebaseuser.getIdToken();
          const deviceId = getDeviceId();

          const response = await axiosInstance.post(
            "/user/login",
            {},
            {
              headers: {
                Authorization: `Bearer ${idToken}`,
                "x-device-id": deviceId,
              },
            }
          );

          if (response.data.requiresOtp) {
            setUser(null);
            localStorage.removeItem("user");
            setIsOtpRequired(true);

            setOtpMessage(
              response.data.message ||
                "Enter the verification code sent to your email."
            );

            setOtpError("");
            router.replace("/verify-otp");
            return;
          }

          if (response.data.result) {
            setIsOtpRequired(false);
            setOtpMessage("");
            setOtpError("");
            login(response.data.result);
          }
        } catch (error: any) {
          console.error("Backend login error:", error);

          setUser(null);
          localStorage.removeItem("user");
          setIsOtpRequired(false);
          setOtpMessage("");

          if (error.response?.status === 409) {
            setOtpError(
              error.response?.data?.message ||
                "A verification is already pending for another device. Please complete that verification or try again after the code expires."
            );
          } else {
            setOtpError(
              error.response?.data?.message ||
                "Unable to complete login. Please try again."
            );
          }
        } finally {
          setAuthReady(true);
        }
      }
    );

    return () => unsubscribe();
  }, [router, login]);

  const verifyOTP = async (otp: string): Promise<boolean> => {
    try {
      setOtpError("");

      if (!/^\d{6}$/.test(otp)) {
        setOtpError("Please enter a valid six-digit OTP.");
        return false;
      }

      const firebaseuser = auth.currentUser;

      if (!firebaseuser) {
        setOtpError("Please sign in with Google again.");
        return false;
      }

      const idToken = await firebaseuser.getIdToken();
      const deviceId = getDeviceId();

      const response = await axiosInstance.post(
        "/user/verify-otp",
        { otp, deviceId },
        {
          headers: {
            Authorization: `Bearer ${idToken}`,
            "x-device-id": deviceId,
          },
        }
      );

      if (!response.data.result) {
        setOtpError("Verification could not be completed.");
        return false;
      }

      login(response.data.result);
      return true;
    } catch (error: any) {
      console.error("OTP verification error:", error);

      setOtpError(
        error.response?.data?.message ||
          "OTP verification failed. Please try again."
      );

      return false;
    }
  };

  return (
    <UserContext.Provider
      value={{
        user,
        authReady,
        login,
        logout,
        handlegooglesignin,
        verifyOTP,
        isOtpRequired,
        otpMessage,
        otpError,
      }}
    >
      {children}
    </UserContext.Provider>
  );
};

export const useUser = () => useContext(UserContext);
