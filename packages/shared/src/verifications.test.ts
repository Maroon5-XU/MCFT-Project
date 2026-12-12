import { describe, expect, it } from 'vitest';
import { reviewDecisionSchema, verificationQueueQuerySchema } from './verifications';

describe('review decisions', () => {
  it('accepts an approval without remarks and drops blank remarks', () => {
    expect(reviewDecisionSchema.parse({ decision: 'approve', remarks: '  ' })).toEqual({
      decision: 'approve',
    });
  });

  it('requires remarks to reject or request changes', () => {
    for (const decision of ['reject', 'request_changes'] as const) {
      const result = reviewDecisionSchema.safeParse({ decision });
      expect(result.success).toBe(false);
      expect(result.error?.issues[0]?.path).toEqual(['remarks']);
    }
    expect(
      reviewDecisionSchema.parse({ decision: 'request_changes', remarks: ' Add the photo. ' }),
    ).toEqual({ decision: 'request_changes', remarks: 'Add the photo.' });
  });

  it('rejects unknown decisions and extra fields', () => {
    expect(reviewDecisionSchema.safeParse({ decision: 'maybe' }).success).toBe(false);
    expect(
      reviewDecisionSchema.safeParse({ decision: 'approve', verification_status: 'verified' })
        .success,
    ).toBe(false);
  });
});

describe('review queue query', () => {
  it('defaults to pending submissions, first page', () => {
    expect(verificationQueueQuerySchema.parse({})).toMatchObject({
      status: 'pending',
      page: 1,
      page_size: 25,
    });
  });

  it('rejects statuses that are not in a queue', () => {
    expect(verificationQueueQuerySchema.safeParse({ status: 'verified' }).success).toBe(false);
  });
});
