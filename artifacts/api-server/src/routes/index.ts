import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import keysRouter from "./keys";
import scriptsRouter from "./scripts";
import usersRouter from "./users";
import auditLogsRouter from "./audit-logs";
import statsRouter from "./stats";
import validateRouter from "./validate";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(keysRouter);
router.use(scriptsRouter);
router.use(usersRouter);
router.use(auditLogsRouter);
router.use(statsRouter);
router.use(validateRouter);

export default router;
