// Bodies that the services send but that no exported type of the app describes as they travel.

export interface LoginRequest {
  email: string
  password: string
}

export interface TwoFactorRequest {
  challenge_token: string
  code: string
}

export interface ForgotPasswordRequest {
  email: string
}
