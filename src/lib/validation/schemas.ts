import { z } from "zod";

export const journeySearchSchema = z
  .object({
    modeFilter: z.enum(["all", "trains", "flights", "buses", "metro"]),
    fromLocation: z
      .string()
      .trim()
      .min(2, "Enter an origin city or station"),
    toLocation: z
      .string()
      .trim()
      .min(2, "Enter a destination city or station"),
    viaStop: z.string().trim().optional(),
    enableMultiStop: z.boolean(),
    departureDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Select a valid departure date"),
    departureTime: z
      .string()
      .regex(/^([01]\d|2[0-3]):([0-5]\d)$/, "Select a valid departure time"),
    passengers: z
      .number()
      .int()
      .min(1, "At least 1 passenger required")
      .max(9, "For 10+ travellers, Group Journey mode is planned"),
    arrivalDeadlineDate: z
      .string()
      .optional()
      .refine(
        (val) => !val || val === "" || /^\d{4}-\d{2}-\d{2}$/.test(val),
        "Select a valid deadline date"
      ),
    arrivalDeadline: z
      .string()
      .optional()
      .refine(
        (val) => !val || val === "" || /^([01]\d|2[0-3]):([0-5]\d)$/.test(val),
        "Enter a valid 24h deadline time"
      ),
    preference: z.enum([
      "best_overall",
      "cheapest",
      "fastest",
      "minimum_transfers",
      "shortest_distance",
      "maximum_rest",
    ]),
  })
  .refine(
    (data) =>
      data.fromLocation.trim().toLowerCase() !==
      data.toLocation.trim().toLowerCase(),
    {
      message: "Origin and destination must be different locations",
      path: ["toLocation"],
    }
  );

export type JourneySearchFormValues = z.infer<typeof journeySearchSchema>;

export const loginFormSchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
  rememberMe: z.boolean().optional(),
});

export type LoginFormValues = z.infer<typeof loginFormSchema>;

export const signupFormSchema = z
  .object({
    fullName: z.string().trim().min(2, "Enter your full name"),
    email: z.string().trim().email("Enter a valid email address"),
    password: z
      .string()
      .min(8, "Password must contain at least 8 characters")
      .regex(/[A-Z]/, "Include at least one uppercase letter")
      .regex(/[a-z]/, "Include at least one lowercase letter")
      .regex(/[0-9]/, "Include at least one number"),
    confirmPassword: z.string().min(1, "Confirm your password"),
    acceptTerms: z.boolean().refine((val) => val === true, {
      message: "Please accept the Terms of Service and Privacy Policy",
    }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export type SignupFormValues = z.infer<typeof signupFormSchema>;

export const verifyEmailCodeSchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Enter the 6-digit verification code"),
});

export type VerifyEmailCodeFormValues = z.infer<typeof verifyEmailCodeSchema>;

export const forgotPasswordSchema = z.object({
  email: z
    .string()
    .trim()
    .email("Enter the email address associated with your account"),
});

export type ForgotPasswordFormValues = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordConfirmSchema = z
  .object({
    email: z.string().trim().email("Enter a valid email address"),
    code: z
      .string()
      .trim()
      .regex(/^\d{6}$/, "Enter the 6-digit reset code"),
    newPassword: z
      .string()
      .min(8, "Password must contain at least 8 characters")
      .regex(/[A-Z]/, "Include at least one uppercase letter")
      .regex(/[a-z]/, "Include at least one lowercase letter")
      .regex(/[0-9]/, "Include at least one number"),
    confirmNewPassword: z.string().min(1, "Confirm your new password"),
  })
  .refine((data) => data.newPassword === data.confirmNewPassword, {
    message: "Passwords do not match",
    path: ["confirmNewPassword"],
  });

export type ResetPasswordConfirmValues = z.infer<
  typeof resetPasswordConfirmSchema
>;

export function evaluatePasswordStrength(password: string): {
  score: 0 | 1 | 2 | 3 | 4;
  label: "Too short" | "Weak" | "Fair" | "Good" | "Strong";
  checks: {
    minLength: boolean;
    hasUpper: boolean;
    hasLower: boolean;
    hasNumber: boolean;
    hasSymbol: boolean;
  };
} {
  const checks = {
    minLength: password.length >= 8,
    hasUpper: /[A-Z]/.test(password),
    hasLower: /[a-z]/.test(password),
    hasNumber: /[0-9]/.test(password),
    hasSymbol: /[^A-Za-z0-9]/.test(password),
  };

  if (!password || password.length < 8) {
    return { score: 0, label: "Too short", checks };
  }

  const passedCount = [
    checks.hasUpper,
    checks.hasLower,
    checks.hasNumber,
    checks.hasSymbol || password.length >= 12,
  ].filter(Boolean).length as 0 | 1 | 2 | 3 | 4;

  const labels: Record<0 | 1 | 2 | 3 | 4, "Weak" | "Fair" | "Good" | "Strong"> =
    {
      0: "Weak",
      1: "Weak",
      2: "Fair",
      3: "Good",
      4: "Strong",
    };

  return {
    score: passedCount,
    label: labels[passedCount],
    checks,
  };
}
