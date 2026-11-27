import {
  Controller,
  Post,
  Get,
  Patch,
  Delete,
  Body,
  Param,
  Req,
  UseGuards,
  ParseUUIDPipe,
} from '@nestjs/common';

import { DesignsService } from './designs.service';
import { CreateDesignDto } from './dto/create-design.dto';
import { UpdateDesignDto } from './dto/update-design.dto';
import { SupabaseAuthGuard } from '../auth/guards/supabase-auth.guard';

@Controller('designs')
@UseGuards(SupabaseAuthGuard)
export class DesignsController {
  constructor(private readonly designsService: DesignsService) {}

  @Post()
  create(@Req() req: any, @Body() dto: CreateDesignDto) {
    return this.designsService.create(req.user.id, dto);
  }

  @Get()
  findAll(@Req() req: any) {
    return this.designsService.findAll(req.user.id);
  }

  @Get(':id')
  findOne(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.designsService.findOne(req.user.id, id);
  }

  @Patch(':id')
  update(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDesignDto,
  ) {
    return this.designsService.update(req.user.id, id, dto);
  }

  @Delete(':id')
  remove(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.designsService.remove(req.user.id, id);
  }
}