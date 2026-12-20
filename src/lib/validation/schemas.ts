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

export const signupFormSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your full name"),
  email: z.string().trim().email("Enter a valid email address"),
  homeCity: z.string().trim().min(2, "Enter your primary city"),
  password: z
    .string()
    .min(8, "Password must contain at least 8 characters")
    .regex(/[A-Z]/, "Include at least one uppercase letter")
    .regex(/[0-9]/, "Include at least one number"),
});

export type SignupFormValues = z.infer<typeof signupFormSchema>;

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email("Enter the email address associated with your account"),
});

export type ForgotPasswordFormValues = z.infer<typeof forgotPasswordSchema>;
