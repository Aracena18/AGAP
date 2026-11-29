import { Module, type DynamicModule } from '@nestjs/common';
import { PREPARED, PreparedReviewController } from './prepared.controller.js';
import type { PreparedReviewService } from './prepared.service.js';
import { REVIEWS, ReviewsController } from './reviews.controller.js';
import type { ReviewService } from './reviews.service.js';

@Module({})
export class ReviewsModule {
  static forRoot(deps: { reviews: ReviewService | null; prepared: PreparedReviewService | null }): DynamicModule {
    return {
      module: ReviewsModule,
      controllers: [ReviewsController, PreparedReviewController],
      providers: [
        { provide: REVIEWS, useValue: deps.reviews },
        { provide: PREPARED, useValue: deps.prepared },
      ],
    };
  }
}
