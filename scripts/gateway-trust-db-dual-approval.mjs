const confirmations = Object.freeze([
  "--confirm-create-gateway-trust-dual-resources",
  "--confirm-bootstrap-gateway-trust-dual-database",
  "--confirm-start-gateway-trust-dual-probe",
]);

// 仅维护者已评审的本机非生产候选；变更镜像需独立复核，不是生产镜像白名单。
const reviewed = Object.freeze({
  imageId: "sha256:09e3758be961e89b9109b7fcceffc62ff47b871db8fb7130fff4da0f5532429e",
  targetDigest: "sha256:09e3758be961e89b9109b7fcceffc62ff47b871db8fb7130fff4da0f5532429e",
  manifestDigest: "sha256:e9947f0a7b20efad7b43c0f4434aa8b067f393f26685247b84eadc811182139e",
  configDigest: "sha256:d68d5886e2ad2cd9ed76fd3441b4748c987a0c5d4de168388473ed55d1398498",
  buildMetadataDigest: "sha256:4aafb9c060c0a3ca5f7f317c5cacb721dda40da9e6b031db5c269dfe75761f60",
});

/** @param {readonly string[]} args 三项独立固定确认。 @param {string} platform 实际宿主平台。 */
export function assertGatewayTrustDualOperationRequest(args, platform) {
  if (
    platform !== "win32" ||
    args.length !== confirmations.length ||
    !confirmations.every((value, index) => args[index] === value)
  ) {
    throw new Error("可信采集双容器需要三项独立固定操作确认及 Windows 本机环境");
  }
}

/** @typedef {{imageId: string, targetDigest: string, manifestDigest: string, configDigest: string, buildMetadataDigest: string, buildMetadataBound: boolean, toolImageApproved: boolean, startupAdmitted: boolean, imageContentVerified: boolean, imageSecurityVerified: boolean}} Image 待绑定的原镜像身份。 */
/** @typedef {{containerId: string, creationId: string}} Database 停止态数据库记录。 */
/** @typedef {{databaseId: string, toolId: string, imageId: string, toolCreationVerified: boolean, startupAdmitted: boolean}} Stopped 双容器停止态记录。 */
/** @typedef {Stopped & {bootstrapHandoff: boolean, toolStarted: boolean, databaseAuthenticated: boolean}} Running 数据库交接记录。 */
const idPattern = /^[0-9a-f]{64}$/u;

/** @param {Image} image 原独立构建元数据身份；本检查不签发任何操作审批。 */
export function assertGatewayTrustDualReviewedImage(image) {
  if (
    !Object.isFrozen(image) ||
    image.imageId !== reviewed.imageId ||
    image.targetDigest !== reviewed.targetDigest ||
    image.manifestDigest !== reviewed.manifestDigest ||
    image.configDigest !== reviewed.configDigest ||
    image.buildMetadataDigest !== reviewed.buildMetadataDigest ||
    image.buildMetadataBound !== true ||
    image.toolImageApproved !== false ||
    image.startupAdmitted !== false ||
    image.imageContentVerified !== false ||
    image.imageSecurityVerified !== false
  ) {
    throw new Error("可信采集双容器镜像不属于本次已评审的有限操作范围");
  }
}

/**
 * 纯进程内审批状态机，不加载 Docker、不签发宿主信任或生产准入。
 * 宿主必须私下绑定由真实镜像审核及创建来源登记取得的原对象。
 * @param {readonly string[]} args 本次独立确认。
 * @param {string} platform 实际平台。
 * @param {{run: unknown}} runner 本次原宿主端口。
 * @param {Image} image 原镜像对象。
 */
export function createGatewayTrustDualOperationApproval(args, platform, runner, image) {
  assertGatewayTrustDualOperationRequest(args, platform);
  assertGatewayTrustDualReviewedImage(image);
  if (typeof runner.run !== "function") {
    throw new Error("可信采集双容器镜像不属于本次已评审的有限操作范围");
  }
  const run = runner.run;
  let stage = "ready";
  /** @type {Database | undefined} 本次实际数据库原记录。 */
  let database;
  /** @type {Stopped | undefined} 本次实际双停止态原记录。 */
  let stopped;
  /** @type {Running | undefined} 本次实际数据库交接原记录。 */
  let running;
  function close() {
    stage = "closed";
    database = undefined;
    stopped = undefined;
    running = undefined;
  }
  /** @param {boolean} matched 当前阶段及原对象是否匹配。 */
  function requireMatch(matched) {
    if (!matched || runner.run !== run) {
      close();
      throw new Error("可信采集双容器独立审批缺失、已消费或证据不一致");
    }
  }
  return Object.freeze({
    assertReady() {
      requireMatch(stage === "ready");
    },
    beginReservation() {
      requireMatch(stage === "ready");
      stage = "reserving";
    },
    /** @param {Database} record 本次新建数据库原记录。 */
    bindDatabase(record) {
      requireMatch(
        stage === "reserving" &&
          Object.isFrozen(record) &&
          idPattern.test(record.containerId) &&
          /^[0-9a-f]{32}$/u.test(record.creationId),
      );
      database = record;
      stage = "database";
    },
    /** @param {unknown} port 原宿主命令端口。 @param {Image} proof 原镜像。 @param {Database} record 原数据库登记。 */
    consumeToolCreation(port, proof, record) {
      requireMatch(stage === "database" && port === run && proof === image && record === database);
      stage = "creatingTool";
    },
    /** @param {Stopped} record 本次实际双停止态登记。 */
    bindStopped(record) {
      requireMatch(
        stage === "creatingTool" &&
          Object.isFrozen(record) &&
          record.databaseId === database?.containerId &&
          idPattern.test(record.toolId) &&
          record.toolId !== record.databaseId &&
          record.imageId === image.imageId &&
          record.toolCreationVerified === true &&
          record.startupAdmitted === false,
      );
      stopped = record;
      stage = "stopped";
    },
    /** @param {unknown} port 原宿主端口。 @param {Image} proof 原镜像。 @param {Database} db 原数据库。 @param {Stopped} record 原双停止态。 */
    consumeDatabaseStartup(port, proof, db, record) {
      requireMatch(
        stage === "stopped" &&
          port === run &&
          proof === image &&
          db === database &&
          record === stopped,
      );
      stage = "startingDatabase";
    },
    /** @param {Running} record 本次原交接登记。 */
    bindRunning(record) {
      requireMatch(
        stage === "startingDatabase" &&
          Object.isFrozen(record) &&
          record.databaseId === stopped?.databaseId &&
          record.toolId === stopped?.toolId &&
          record.imageId === image.imageId &&
          record.toolCreationVerified === true &&
          record.bootstrapHandoff === true &&
          record.toolStarted === false &&
          record.databaseAuthenticated === false &&
          record.startupAdmitted === false,
      );
      running = record;
      stage = "running";
    },
    /** @param {unknown} port 原宿主端口。 @param {Image} proof 原镜像。 @param {Database} db 原数据库。 @param {Running} record 原交接。 */
    consumeProbeStartup(port, proof, db, record) {
      requireMatch(
        stage === "running" &&
          port === run &&
          proof === image &&
          db === database &&
          record === running,
      );
      stage = "consumed";
    },
    close,
  });
}
