export type SeatComputedStatus = 'AVAILABLE' | 'HELD' | 'SOLD';

export interface SeatWithStatusResponse {
    id: string;
    seatNumber: string;
    price: number;
    status: SeatComputedStatus;
}