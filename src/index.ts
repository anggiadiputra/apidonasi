import { app } from "./app.js";

(BigInt.prototype as any).toJSON = function () {
  return this.toString();
};

const port = process.env.PORT ? parseInt(process.env.PORT, 10) : 5001;
const host = process.env.HOST || "0.0.0.0";

const start = async () => {
  try {
    await app.listen({ port, host });
    app.log.info(`Server is running at http://${host}:${port}`);
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
};

start();
