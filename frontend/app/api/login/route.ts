import { NextResponse } from "next/server";

const API_URL = "http://127.0.0.1:8000";

export async function POST(request: Request) {
  const formData = await request.formData();
  const username = String(formData.get("username") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!username || !password) {
    return NextResponse.redirect(new URL("/?error=missing", request.url));
  }

  try {
    const response = await fetch(
      `${API_URL}/login?username=${encodeURIComponent(
        username
      )}&password=${encodeURIComponent(password)}`,
      { method: "POST" }
    );
    const data = await response.json();

    if (!response.ok || data.role !== "admin") {
      return NextResponse.redirect(new URL("/?error=invalid", request.url));
    }

    const redirect = NextResponse.redirect(
      new URL("/dashboard/advanced", request.url)
    );

    redirect.cookies.set("healthcare_user", "admin", {
      maxAge: 60 * 60 * 8,
      path: "/",
      sameSite: "lax",
    });

    return redirect;
  } catch {
    return NextResponse.redirect(new URL("/?error=backend", request.url));
  }
}
