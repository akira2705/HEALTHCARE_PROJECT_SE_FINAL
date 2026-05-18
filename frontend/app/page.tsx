type HomeProps = {
  searchParams?: Promise<{
    error?: string;
  }>;
};

const errorMessages: Record<string, string> = {
  missing: "Enter the admin username and password.",
  invalid: "Admin login failed. Use admin / admin.",
  backend: "Backend connection failed. Start FastAPI on port 8000.",
};

export default async function Home({ searchParams }: HomeProps) {
  const params = await searchParams;
  const error = params?.error ? errorMessages[params.error] : "";

  return (
    <main className="min-h-screen bg-gradient-to-br from-[#08141b] via-[#0d2b36] to-[#1d5b66] flex items-center justify-center overflow-hidden">
      <div className="absolute w-[600px] h-[600px] bg-cyan-500/20 blur-3xl rounded-full top-[-150px] left-[-150px]" />
      <div className="absolute w-[500px] h-[500px] bg-blue-500/20 blur-3xl rounded-full bottom-[-150px] right-[-100px]" />

      <div className="relative w-[950px] h-[550px] rounded-3xl overflow-hidden shadow-[0_0_50px_rgba(0,0,0,0.5)] border border-white/10 flex backdrop-blur-xl">
        <div className="w-1/2 bg-gradient-to-br from-cyan-400 via-blue-500 to-blue-800 flex flex-col justify-center items-center p-12 relative overflow-hidden">
          <div className="absolute w-[300px] h-[300px] bg-white/10 rounded-full blur-3xl top-[-100px] right-[-100px]" />

          <h1 className="text-6xl font-extrabold text-white mb-6 text-center tracking-wide drop-shadow-lg">
            Healthcare
          </h1>

          <p className="text-white/90 text-2xl text-center leading-10 font-light">
            Change Impact <br />
            Intelligence Platform
          </p>
        </div>

        <form
          action="/api/login"
          method="post"
          className="w-1/2 bg-[#07111c]/95 flex flex-col justify-center px-14"
        >
          <h2 className="text-5xl font-bold text-white mb-12 tracking-wide">
            Login
          </h2>

          <input
            name="username"
            type="text"
            placeholder="Username"
            defaultValue="admin"
            className="mb-6 h-14 rounded-2xl bg-white/10 border border-white/10 px-5 text-white text-lg outline-none focus:border-cyan-400 transition-all"
          />

          <input
            name="password"
            type="password"
            placeholder="Password"
            defaultValue="admin"
            className="mb-8 h-14 rounded-2xl bg-white/10 border border-white/10 px-5 text-white text-lg outline-none focus:border-cyan-400 transition-all"
          />

          <button
            type="submit"
            className="h-14 rounded-2xl bg-gradient-to-r from-cyan-400 to-blue-600 text-white font-bold text-lg hover:scale-[1.02] transition-all shadow-lg"
          >
            Login
          </button>

          {error && (
            <p className="mt-4 rounded-xl border border-red-300/20 bg-red-400/10 px-4 py-3 text-sm font-medium text-red-100">
              {error}
            </p>
          )}

          <p className="text-white/40 text-sm mt-8 text-center">
            Secure Healthcare Infrastructure Access
          </p>
        </form>
      </div>
    </main>
  );
}
