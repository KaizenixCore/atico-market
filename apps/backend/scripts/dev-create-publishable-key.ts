import { MedusaContainer } from "@medusajs/framework";
import { createApiKeysWorkflow } from "@medusajs/medusa/core-flows";

// DEV-only: creates a publishable API key for the DEV storefront/admin and
// prints ONLY the token to stdout. Mirrors initial-data-seed.ts (the project's
// own proven way to create publishable keys).
export default async function devCreatePublishableKey({
  container,
}: {
  container: MedusaContainer;
}) {
  const { result } = await createApiKeysWorkflow(container).run({
    input: {
      api_keys: [
        {
          title: "DEV storefront",
          type: "publishable",
          created_by: "",
        },
      ],
    },
  });

  const [apiKey] = result;
  console.log(apiKey.token);
}
