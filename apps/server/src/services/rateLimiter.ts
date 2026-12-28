import {
  RATE_LIMIT_INPUT_BURST,
  RATE_LIMIT_INPUT_DROPS_DISCONNECT,
  RATE_LIMIT_INPUT_DROP_WINDOW_MS,
  RATE_LIMIT_INPUT_PER_SEC,
  RATE_LIMIT_PING_BURST,
  RATE_LIMIT_PING_PER_SEC,
  RATE_LIMIT_ROOM_BURST,
  RATE_LIMIT_ROOM_PER_SEC,
} from '@turbo-rush/shared';

interface Bucket {
  tokens: number;
  lastRefillMs: number;
  ratePerSec: number;
  burst: number;
}

function consume(bucket: Bucket, nowMs: number): boolean {
  const elapsedS = Math.max(0, (nowMs - bucket.lastRefillMs) / 1000);
  bucket.tokens = Math.min(bucket.burst, bucket.tokens + elapsedS * bucket.ratePerSec);
  bucket.lastRefillMs = nowMs;
  if (bucket.tokens >= 1) {
    bucket.tokens -= 1;
    return true;
  }
  return false;
}

export class SocketRateLimiter {
  private inputBucket: Bucket;
  private roomBucket: Bucket;
  private pingBucket: Bucket;
  private chatBucket: Bucket;
  private inputDropTimes: number[] = [];

  constructor(nowMs: number = Date.now()) {
    this.inputBucket = {
      tokens: RATE_LIMIT_INPUT_BURST,
      lastRefillMs: nowMs,
      ratePerSec: RATE_LIMIT_INPUT_PER_SEC,
      burst: RATE_LIMIT_INPUT_BURST,
    };
    this.roomBucket = {
      tokens: RATE_LIMIT_ROOM_BURST,
      lastRefillMs: nowMs,
      ratePerSec: RATE_LIMIT_ROOM_PER_SEC,
      burst: RATE_LIMIT_ROOM_BURST,
    };
    this.pingBucket = {
      tokens: RATE_LIMIT_PING_BURST,
      lastRefillMs: nowMs,
      ratePerSec: RATE_LIMIT_PING_PER_SEC,
      burst: RATE_LIMIT_PING_BURST,
    };
    this.chatBucket = {
      tokens: 3,
      lastRefillMs: nowMs,
      ratePerSec: 0.67, // ~1 quick-chat message per 1.5s, burst 3
      burst: 3,
    };
  }

  allowInput(nowMs: number = Date.now()): { allowed: boolean; shouldDisconnect: boolean } {
    if (consume(this.inputBucket, nowMs)) {
      return { allowed: true, shouldDisconnect: false };
    }
    this.inputDropTimes.push(nowMs);
    const cutoff = nowMs - RATE_LIMIT_INPUT_DROP_WINDOW_MS;
    while (this.inputDropTimes.length > 0 && this.inputDropTimes[0] < cutoff) {
      this.inputDropTimes.shift();
    }
    return {
      allowed: false,
      shouldDisconnect: this.inputDropTimes.length > RATE_LIMIT_INPUT_DROPS_DISCONNECT,
    };
  }

  allowRoom(nowMs: number = Date.now()): boolean {
    return consume(this.roomBucket, nowMs);
  }

  allowPing(nowMs: number = Date.now()): boolean {
    return consume(this.pingBucket, nowMs);
  }

  allowChat(nowMs: number = Date.now()): boolean {
    return consume(this.chatBucket, nowMs);
  }
}
