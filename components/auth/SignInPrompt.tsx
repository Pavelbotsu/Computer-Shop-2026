import SignInButton from "./SignInButton";

/** Readable "please sign in" state for protected pages (no redirect loop, no data). */
export default function SignInPrompt({ title, text, returnTo }: { title: string; text: string; returnTo: string }) {
  return (
    <section className="content" aria-labelledby="sign-in-prompt-title">
      <h1 id="sign-in-prompt-title">{title}</h1>
      <p className="notice" role="status">
        {text}
      </p>
      <SignInButton returnTo={returnTo} />
    </section>
  );
}
