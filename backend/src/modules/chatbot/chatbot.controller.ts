import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { OptionalUser } from '../../common/decorators/optional-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { OptionalJwtAuthGuard } from '../../common/guards/optional-jwt-auth.guard';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { ChatbotService, type ChatMessageView, type ChatReply } from './chatbot.service';
import { SendMessageDto } from './dto/chatbot.dto';

/** Guests can chat and search; booking requires a logged-in tenant (send the Bearer token when available). */
@Controller('chatbot')
@Public()
@UseGuards(OptionalJwtAuthGuard)
export class ChatbotController {
  constructor(private readonly chatbotService: ChatbotService) {}

  /** POST /api/chatbot/messages */
  @Post('messages')
  @HttpCode(HttpStatus.OK)
  sendMessage(@Body() dto: SendMessageDto, @OptionalUser() user: AuthUser | null): Promise<ChatReply> {
    return this.chatbotService.handleMessage(dto, user);
  }

  /** GET /api/chatbot/sessions/:sessionId/messages — restores the conversation after a page reload. */
  @Get('sessions/:sessionId/messages')
  getHistory(
    @Param('sessionId', new ParseUUIDPipe()) sessionId: string,
    @OptionalUser() user: AuthUser | null,
  ): Promise<ChatMessageView[]> {
    return this.chatbotService.getHistory(sessionId, user);
  }
}
