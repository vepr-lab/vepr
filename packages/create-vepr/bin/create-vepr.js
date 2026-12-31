#!/usr/bin/env node
import { runCreateVepr } from "../dist/index.js";

const code = await runCreateVepr();
process.exit(code);
