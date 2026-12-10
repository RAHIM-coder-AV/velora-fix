import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json(
    {
      success: false,
      error:
        "Delivery integrations are disabled pending verified provider documentation.",
      code: "PROVIDER_CONTRACT_UNVERIFIED",
    },
    { status: 503 },
  );
}
