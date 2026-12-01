import { SignInButton, SignUpButton, UserButton, useAuth } from '@clerk/react'

export function AccountMenu() {
  const { isSignedIn } = useAuth()
  if (!isSignedIn) {
    return <div className="account-actions"><SignInButton mode="modal"><button className="sign-in-button">Sign in</button></SignInButton><SignUpButton mode="modal"><button className="create-account">Create account</button></SignUpButton></div>
  }
  return <div className="account-actions"><span className="account-label">Your account</span><UserButton /></div>
}
