import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import type { JwtAccessPayload } from '../../common/interfaces/auth.interface';
import {
  userRoom,
  type BillingCompletedPayload,
  type DirectMessagePayload,
  type ClientToServerEvents,
  type NotificationPayload,
  type InterServerEvents,
  type ServerToClientEvents,
  type SocketData,
} from './notification.types';

type TypedSocket = Socket<ClientToServerEvents, ServerToClientEvents, InterServerEvents, SocketData>;

/**
 * Real-time channel. Client connects with:
 *   io(`${API_URL}/notifications`, { auth: { token: accessToken }, withCredentials: true })
 * Each authenticated socket joins the room `user:{id}`, so all tabs/devices of a user receive events.
 */
@WebSocketGateway({
  namespace: '/notifications',
  cors: {
    origin: (process.env.FRONTEND_URL ?? 'http://localhost:3000').split(',').map((url) => url.trim()),
    credentials: true,
  },
})
export class NotificationsGateway implements OnGatewayConnection<TypedSocket>, OnGatewayDisconnect<TypedSocket> {
  @WebSocketServer()
  private readonly server!: Server<ClientToServerEvents, ServerToClientEvents, InterServerEvents, SocketData>;

  private readonly logger = new Logger(NotificationsGateway.name);

  constructor(
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
  ) {}

  async handleConnection(client: TypedSocket): Promise<void> {
    const token = this.extractToken(client);
    if (token === null) {
      client.disconnect(true);
      return;
    }
    try {
      const payload = await this.jwtService.verifyAsync<JwtAccessPayload>(token, {
        secret: this.config.getOrThrow<string>('JWT_ACCESS_SECRET'),
      });
      client.data.userId = payload.sub;
      client.data.role = payload.role;
      await client.join(userRoom(payload.sub));
    } catch {
      this.logger.debug(`Rejected socket ${client.id}: invalid token`);
      client.disconnect(true);
    }
  }

  handleDisconnect(client: TypedSocket): void {
    this.logger.debug(`Socket ${client.id} disconnected`);
  }

  emitNotification(userId: number, payload: NotificationPayload): void {
    this.server.to(userRoom(userId)).emit('notification:new', payload);
  }

  emitUnreadCount(userId: number, count: number): void {
    this.server.to(userRoom(userId)).emit('notification:unread-count', { count });
  }

  emitBillingCompleted(userId: number, payload: BillingCompletedPayload): void {
    this.server.to(userRoom(userId)).emit('billing:completed', payload);
  }

  emitMessage(userId: number, payload: DirectMessagePayload): void {
    this.server.to(userRoom(userId)).emit('message:new', payload);
  }

  emitMessageUnreadCount(userId: number, count: number): void {
    this.server.to(userRoom(userId)).emit('message:unread-count', { count });
  }

  private extractToken(client: TypedSocket): string | null {
    const authToken: unknown = client.handshake.auth['token'];
    if (typeof authToken === 'string' && authToken.length > 0) {
      return authToken.replace(/^Bearer\s+/i, '');
    }
    const header = client.handshake.headers.authorization;
    if (typeof header === 'string' && header.startsWith('Bearer ')) {
      return header.slice('Bearer '.length);
    }
    return null;
  }
}
