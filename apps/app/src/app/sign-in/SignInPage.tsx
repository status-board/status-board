import { SignIn as ClerkSignIn } from "@clerk/nextjs";
import { hasUsers } from "@/lib/auth/better-auth";
import { settings } from "@/lib/settings";
import { SignIn } from "./SignIn";

/**
 * For someone who isn't signed in. They go to `next` afterwards, which has to be
 * a page of ours and never an address that came with the request.
 */
export async function SignInPage({ next = "/" }: { next?: string }) {
	if (settings().hosted) {
		return (
			<main className="flex min-h-dvh items-center justify-center px-5 py-10">
				<ClerkSignIn
					routing="hash"
					withSignUp
					forceRedirectUrl={next}
					signUpForceRedirectUrl={next}
				/>
			</main>
		);
	}
	return (
		<SignIn
			firstUser={!(await hasUsers())}
			canSignUp={settings().openSignUp}
			next={next}
		/>
	);
}
