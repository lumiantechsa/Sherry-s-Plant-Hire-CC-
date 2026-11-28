/** Centralised environment access. Nothing is required: the system runs self-contained. */
export const publicEnv = {
  appUrl: () => process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
};

export const APP_TIMEZONE = process.env.NEXT_PUBLIC_APP_TIMEZONE ?? "Africa/Johannesburg";
