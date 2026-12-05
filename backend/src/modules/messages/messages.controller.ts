import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { UserRole } from '../../database/enums';
import { MessagesQueryDto, SendMessageDto, StartConversationDto } from './dto/messages.dto';
import { MessagesService, type ConversationView, type MessagePage, type MessageView } from './messages.service';

/** /api/conversations — tenant <-> landlord direct messages. */
@Controller('conversations')
@Roles(UserRole.TENANT, UserRole.LANDLORD)
export class MessagesController {
  constructor(private readonly service: MessagesService) {}

  @Get()
  list(@CurrentUser() user: AuthUser): Promise<ConversationView[]> {
    return this.service.list(user);
  }

  @Get('unread-count')
  async unreadCount(@CurrentUser() user: AuthUser): Promise<{ count: number }> {
    return { count: await this.service.unreadCount(user) };
  }

  /** Tenant: open the thread with the landlord of a room (from the room page). */
  @Post()
  @Roles(UserRole.TENANT)
  @HttpCode(HttpStatus.OK)
  start(@Body() dto: StartConversationDto, @CurrentUser() user: AuthUser): Promise<ConversationView> {
    return this.service.start(dto.roomId, user);
  }

  @Get(':id')
  get(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser): Promise<ConversationView> {
    return this.service.view(id, user);
  }

  @Get(':id/messages')
  messages(
    @Param('id', ParseIntPipe) id: number,
    @Query() query: MessagesQueryDto,
    @CurrentUser() user: AuthUser,
  ): Promise<MessagePage> {
    return this.service.messagesOf(id, query, user);
  }

  @Post(':id/messages')
  send(@Param('id', ParseIntPipe) id: number, @Body() dto: SendMessageDto, @CurrentUser() user: AuthUser): Promise<MessageView> {
    return this.service.send(id, dto, user);
  }

  @Post(':id/read')
  @HttpCode(HttpStatus.NO_CONTENT)
  read(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser): Promise<void> {
    return this.service.read(id, user);
  }
}
