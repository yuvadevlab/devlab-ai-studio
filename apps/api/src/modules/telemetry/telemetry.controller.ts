import { Body, Controller, HttpCode, HttpStatus, Post, UseGuards } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { telemetryBatchSchema, type TelemetryBatchInput } from "@devlab-ai-studio/validation";
import { StudioApiRoute } from "@devlab-ai-studio/shared-types";
import { M2mOnlyGuard } from "../../common/auth/m2m-only.guard";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import { TelemetryService } from "./telemetry.service";

@ApiTags(StudioApiRoute.TELEMETRY)
@Controller(StudioApiRoute.TELEMETRY)
export class TelemetryController {
  constructor(private readonly telemetryService: TelemetryService) {}

  @Post(StudioApiRoute.TELEMETRY_INGEST)
  @UseGuards(M2mOnlyGuard)
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({ summary: "Batch-ingest async run, attempt, and tool telemetry events" })
  ingestBatch(@Body(new ZodValidationPipe(telemetryBatchSchema)) body: TelemetryBatchInput) {
    return this.telemetryService.ingestBatch(body);
  }
}
