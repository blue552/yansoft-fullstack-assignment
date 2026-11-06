import { IsNotEmpty, IsString } from 'class-validator';

export class HoldSeatDto {
    @IsString({ message: 'seatId must be a string' })
    @IsNotEmpty({ message: 'seatId is required' })
    seatId: string;
}