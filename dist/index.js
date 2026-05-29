"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const app_js_1 = require("./app.js");
BigInt.prototype.toJSON = function () {
    return this.toString();
};
const port = process.env.PORT ? parseInt(process.env.PORT, 10) : 5001;
const host = process.env.HOST || "0.0.0.0";
const start = async () => {
    try {
        await app_js_1.app.listen({ port, host });
        app_js_1.app.log.info(`Server is running at http://${host}:${port}`);
    }
    catch (err) {
        app_js_1.app.log.error(err);
        process.exit(1);
    }
};
start();
