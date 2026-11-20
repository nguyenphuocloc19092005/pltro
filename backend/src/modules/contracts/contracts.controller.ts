import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { UserRole } from '../../database/enums';
import { ContractsService, type ContractView, type TenantSummary } from './contracts.service';
import {
  CreateContractDto,
  ExtendContractDto,
  ListContractsQueryDto,
  TenantLookupQueryDto,
  TerminateContractDto,
} from './dto/contracts.dto';

/** /api/landlord/contracts and /api/landlord/tenants/lookup */
@Controller('landlord')
@Roles(UserRole.LANDLORD, UserRole.ADMIN)
export class LandlordContractsController {
  constructor(private readonly service: ContractsService) {}

  @Get('tenants/lookup')
  lookupTenant(@Query() query: TenantLookupQueryDto): Promise<TenantSummary> {
    return this.service.lookupTenant(query.q);
  }

  @Get('contracts')
  list(@Query() query: ListContractsQueryDto, @CurrentUser() user: AuthUser): Promise<ContractView[]> {
    return this.service.list(user, query);
  }

  @Get('contracts/:id')
  get(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser): Promise<ContractView> {
    return this.service.get(id, user);
  }

  @Post('contracts')
  create(@Body() dto: CreateContractDto, @CurrentUser() user: AuthUser): Promise<ContractView> {
    return this.service.create(dto, user);
  }

  @Post('contracts/:id/activate')
  @HttpCode(HttpStatus.OK)
  activate(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser): Promise<ContractView> {
    return this.service.activate(id, user);
  }

  @Post('contracts/:id/extend')
  @HttpCode(HttpStatus.OK)
  extend(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ExtendContractDto,
    @CurrentUser() user: AuthUser,
  ): Promise<ContractView> {
    return this.service.extend(id, dto, user);
  }

  @Post('contracts/:id/terminate')
  @HttpCode(HttpStatus.OK)
  terminate(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: TerminateContractDto,
    @CurrentUser() user: AuthUser,
  ): Promise<ContractView> {
    return this.service.terminate(id, dto, user);
  }
}

/** /api/tenant/contracts — the tenant's own contracts. */
@Controller('tenant/contracts')
@Roles(UserRole.TENANT)
export class TenantContractsController {
  constructor(private readonly service: ContractsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser): Promise<ContractView[]> {
    return this.service.list(user, {});
  }

  @Get(':id')
  get(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser): Promise<ContractView> {
    return this.service.get(id, user);
  }
}
