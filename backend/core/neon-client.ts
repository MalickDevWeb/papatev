export const neonDbService: any = new Proxy({}, {
  get: (_target, property: string) => (...args: any[]) =>
    import("../../src/db/neon-service.ts").then(({ neonDbService: service }) => {
      const method = service[property as keyof typeof service];
      if (typeof method !== "function") {
        throw new Error(`Neon service method not found: ${property}`);
      }
      return method.apply(service, args);
    }),
});
