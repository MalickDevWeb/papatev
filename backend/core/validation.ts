import express from "express";

export function validateBody(schema: { safeParse: (value: unknown) => any }) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json({
        success: false,
        error: "Données invalides",
        issues: result.error.issues.map((issue: any) => ({
          path: issue.path,
          message: issue.message,
        })),
      });
    }
    req.body = result.data;
    next();
  };
}
